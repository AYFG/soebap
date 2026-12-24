package dev.soebap.nutrition.application;

import java.util.List;
import java.util.Optional;

import dev.soebap.common.claude.TokenUsage;
import dev.soebap.nutrition.application.FoodNutrition.Per100g;

/** 음식의 영양을 추정한다. 외부 서비스를 부르므로 느리고, 실패할 수 있고, 돈이 든다. */
public interface FoodEstimator {

	/**
	 * @param portionGrams 1인분의 중량. 중량 없이 물은 음식에만 쓴다
	 * @param understoodAs 알아들은 이름. 적은 이름과 같으면 비어 있어도 된다
	 */
	record Estimate(Per100g per100g, Integer portionGrams, String understoodAs) {
	}

	/** @param foods 물은 순서대로. 음식이 아니거나 알 수 없으면 비어 있다 */
	record Result(List<Optional<Estimate>> foods, TokenUsage usage) {
	}

	boolean isConfigured();

	/** @throws ModelCallException 결과를 얻지 못했을 때 */
	Result estimate(List<FoodPortion> foods);

}
