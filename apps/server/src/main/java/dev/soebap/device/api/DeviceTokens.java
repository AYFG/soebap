package dev.soebap.device.api;

import java.util.Optional;
import java.util.UUID;

import dev.soebap.common.api.ApiException;

import org.springframework.http.HttpStatus;

/** 기기 토큰을 확인한다. */
public interface DeviceTokens {

	Optional<AuthenticatedDevice> authenticate(String token);

	/** 인증한 뒤에 연결이 끊기지 않았는지 다시 확인한다. */
	boolean isActive(UUID deviceId);

	/**
	 * 기록을 쓰기 직전에 {@code ErasureLock} 안에서 부른다. 기다리는 사이에 기록을 모두 지웠거나 다른 휴대폰을 등록했으면 받지
	 * 않는다. 받으면 지운 기록이 되살아난다.
	 */
	default void requireActive(UUID deviceId) {
		if (!isActive(deviceId)) {
			throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "연결이 끊긴 휴대폰입니다.");
		}
	}

}
