package dev.soebap.device.api;

import java.util.UUID;

import dev.soebap.common.api.CurrentUser;

/** 기기 토큰으로 확인한 휴대폰과 그 주인. */
public record AuthenticatedDevice(UUID userId, UUID deviceId) implements CurrentUser {
}
