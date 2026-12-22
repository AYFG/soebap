package dev.soebap.device.api;

import java.util.Optional;

/** 기기 토큰을 확인한다. 요청 인증을 맡는 auth 모듈이 부른다. */
public interface DeviceTokens {

	Optional<AuthenticatedDevice> authenticate(String token);

}
