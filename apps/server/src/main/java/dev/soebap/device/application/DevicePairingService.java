package dev.soebap.device.application;

import java.time.Clock;
import java.time.Instant;
import java.util.Locale;
import java.util.UUID;

import dev.soebap.common.api.ApiException;
import dev.soebap.device.domain.Device;
import dev.soebap.device.domain.PairingCode;
import dev.soebap.device.domain.SecretGenerator;
import dev.soebap.device.domain.SecretHash;
import dev.soebap.device.infra.DeviceRepository;
import dev.soebap.device.infra.PairingCodeRepository;

import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/** 등록 코드를 만들고, 코드를 가져온 휴대폰을 등록한다. */
@Service
public class DevicePairingService {

	private final PairingCodeRepository codes;

	private final DeviceRepository devices;

	private final Clock clock;

	DevicePairingService(PairingCodeRepository codes, DeviceRepository devices, Clock clock) {
		this.codes = codes;
		this.devices = devices;
		this.clock = clock;
	}

	/** 새 코드를 만든다. 이전 코드는 덮어써서 더 이상 쓸 수 없다. */
	@Transactional
	public String issueCode(UUID userId) {
		String code = SecretGenerator.pairingCode();
		codes.save(new PairingCode(userId, SecretHash.of(code), clock.instant()));
		return code;
	}

	/** 코드를 쓰고, 이전 휴대폰을 중지하고, 새 휴대폰을 등록한다. 셋 중 하나라도 실패하면 모두 취소된다. */
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public PairedDevice pair(String code, String deviceName) {
		Instant now = clock.instant();
		PairingCode pairingCode = codes.findByCodeHash(SecretHash.of(code.strip().toUpperCase(Locale.ROOT)))
			.filter(found -> !found.isExpired(now))
			.orElseThrow(() -> new ApiException(HttpStatus.BAD_REQUEST, "PAIRING_CODE_INVALID",
					"등록 코드가 올바르지 않거나 만료되었습니다."));
		codes.delete(pairingCode);

		UUID userId = pairingCode.userId();
		devices.findByUserIdAndRevokedAtIsNull(userId).forEach(previous -> previous.revoke(now));

		String token = SecretGenerator.deviceToken();
		Device device = devices
			.save(new Device(UUID.randomUUID(), userId, deviceName.strip(), SecretHash.of(token), now));
		return new PairedDevice(device.id(), token);
	}

}
