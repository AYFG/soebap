package dev.soebap.nutrition.application;

import java.text.Normalizer;

/** 추정할 음식 하나. 띄어쓰기 수만 다른 이름은 같은 음식으로 본다. */
public record FoodPortion(String name, int grams) {

	public FoodPortion {
		name = Normalizer.normalize(name, Normalizer.Form.NFC).strip().replaceAll("\\s+", " ");
	}

}
