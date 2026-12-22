package dev.soebap.device.domain;

import java.security.SecureRandom;
import java.util.Base64;

/** 등록 코드와 기기 토큰을 만든다. */
public final class SecretGenerator {

	/** 손으로 옮겨 적을 때 헷갈리는 I, L, O, U를 뺐다. 32글자라 한 글자가 5비트다. */
	private static final String CODE_ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

	private static final int CODE_LENGTH = 10;

	private static final int TOKEN_BYTES = 32;

	private static final SecureRandom RANDOM = new SecureRandom();

	private SecretGenerator() {
	}

	public static String pairingCode() {
		StringBuilder code = new StringBuilder(CODE_LENGTH);
		for (int i = 0; i < CODE_LENGTH; i++) {
			code.append(CODE_ALPHABET.charAt(RANDOM.nextInt(CODE_ALPHABET.length())));
		}
		return code.toString();
	}

	public static String deviceToken() {
		byte[] bytes = new byte[TOKEN_BYTES];
		RANDOM.nextBytes(bytes);
		return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
	}

}
