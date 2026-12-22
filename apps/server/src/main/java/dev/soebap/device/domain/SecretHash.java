package dev.soebap.device.domain;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;

/**
 * 토큰과 등록 코드를 저장할 때 쓰는 SHA-256 해시.
 *
 * <p>사람이 정한 비밀번호는 추측하기 쉬워 느린 bcrypt를 쓰지만, 토큰은 서버가 만든 긴 무작위 값이라
 * 빠른 해시로 충분하다. 같은 값이면 해시도 같아서 바로 찾을 수 있다.
 */
public final class SecretHash {

	private SecretHash() {
	}

	public static String of(String secret) {
		try {
			byte[] hash = MessageDigest.getInstance("SHA-256").digest(secret.getBytes(StandardCharsets.UTF_8));
			return HexFormat.of().formatHex(hash);
		}
		catch (NoSuchAlgorithmException ex) {
			throw new IllegalStateException(ex);
		}
	}

}
