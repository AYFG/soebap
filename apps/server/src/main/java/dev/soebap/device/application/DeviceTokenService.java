package dev.soebap.device.application;

import java.util.Optional;
import java.util.UUID;

import dev.soebap.device.api.AuthenticatedDevice;
import dev.soebap.device.api.DeviceTokens;
import dev.soebap.device.domain.SecretHash;
import dev.soebap.device.infra.DeviceRepository;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
class DeviceTokenService implements DeviceTokens {

	private final DeviceRepository devices;

	DeviceTokenService(DeviceRepository devices) {
		this.devices = devices;
	}

	@Override
	@Transactional(readOnly = true)
	public Optional<AuthenticatedDevice> authenticate(String token) {
		return devices.findByTokenHashAndRevokedAtIsNull(SecretHash.of(token))
			.map(device -> new AuthenticatedDevice(device.userId(), device.id()));
	}

	@Override
	@Transactional(readOnly = true)
	public boolean isActive(UUID deviceId) {
		return devices.existsByIdAndRevokedAtIsNull(deviceId);
	}

}
