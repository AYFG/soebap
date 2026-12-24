package dev.soebap.nutrition.application;

import java.text.Normalizer;

/**
 * 추정할 음식 하나. 띄어쓰기 수만 다른 이름은 같은 음식으로 본다.
 *
 * @param grams 모르면 {@code null}. 흔한 1인분을 짐작한다
 */
public record FoodPortion(String name, Integer grams) {

	private static final int MAX_NAME = 100;

	public FoodPortion {
		name = Normalizer.normalize(name, Normalizer.Form.NFC).strip().replaceAll("\\s+", " ");
	}

	/** 다르게 알아들은 이름만 남긴다. 띄어쓰기나 대소문자만 다르면 같은 이름이다. */
	String differentName(String understood) {
		if (understood == null) {
			return null;
		}
		String other = new FoodPortion(understood, null).name();
		boolean same = other.replace(" ", "").equalsIgnoreCase(name.replace(" ", ""));
		return (same || other.isEmpty() || other.length() > MAX_NAME) ? null : other;
	}

}
