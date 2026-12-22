package dev.soebap.auth.web;

import java.util.UUID;

import dev.soebap.common.api.CurrentUser;

/** 접근 토큰으로 확인한 Claude. 토큰을 승인한 사용자의 기록만 볼 수 있다. */
record ConnectedClaude(UUID userId) implements CurrentUser {
}
