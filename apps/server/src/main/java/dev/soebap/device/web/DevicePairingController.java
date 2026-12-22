package dev.soebap.device.web;

import java.time.Clock;
import java.time.Duration;
import java.util.UUID;

import dev.soebap.common.api.AttemptLimiter;
import dev.soebap.device.application.DevicePairingService;
import dev.soebap.device.application.PairedDevice;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
class DevicePairingController {

	record PairRequest(@NotBlank @Size(max = 100) String code, @NotBlank @Size(max = 100) String deviceName) {
	}

	record PairResponse(@NotNull UUID deviceId, @NotNull String deviceToken) {
	}

	private final DevicePairingService pairing;

	private final AttemptLimiter limiter;

	DevicePairingController(DevicePairingService pairing, Clock clock) {
		this.pairing = pairing;
		this.limiter = new AttemptLimiter(10, Duration.ofMinutes(5), clock);
	}

	@Operation(operationId = "pairDevice", summary = "일회용 코드로 휴대폰을 등록하고 기기 토큰을 받는다")
	@SecurityRequirements
	@PostMapping("/api/v1/devices/pair")
	PairResponse pair(@Valid @RequestBody PairRequest request) {
		limiter.acquire();
		PairedDevice paired = pairing.pair(request.code(), request.deviceName());
		limiter.reset();
		return new PairResponse(paired.deviceId(), paired.deviceToken());
	}

}
