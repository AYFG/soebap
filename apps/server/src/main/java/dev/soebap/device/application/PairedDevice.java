package dev.soebap.device.application;

import java.util.UUID;

/** 방금 등록한 휴대폰. 토큰 원문은 이때 한 번만 돌려준다. */
public record PairedDevice(UUID deviceId, String deviceToken) {

	@Override
	public String toString() {
		return "PairedDevice[deviceId=" + deviceId + "]";
	}

}
