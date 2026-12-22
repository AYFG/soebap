package dev.soebap.common.api;

import java.util.UUID;

/** 인증된 사용자. 로그인이든 기기 토큰이든 인증이 끝나면 이 모양으로 꺼내 쓴다. */
public interface CurrentUser {

	UUID userId();

}
