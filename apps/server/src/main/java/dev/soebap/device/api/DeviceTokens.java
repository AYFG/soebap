package dev.soebap.device.api;

import java.util.Optional;
import java.util.UUID;

/** 기기 토큰을 확인한다. */
public interface DeviceTokens {

	Optional<AuthenticatedDevice> authenticate(String token);

	/** 인증한 뒤에 연결이 끊기지 않았는지 다시 확인한다. */
	boolean isActive(UUID deviceId);

}
