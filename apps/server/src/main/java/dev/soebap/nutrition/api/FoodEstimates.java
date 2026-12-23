package dev.soebap.nutrition.api;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;

/** 음식 이름과 중량으로 영양을 추정한다. 하루 횟수와 저장해 둔 값은 앱이 직접 물을 때와 함께 쓴다. */
public interface FoodEstimates {

	/** @param grams 1–9999 */
	record Food(String name, int grams) {
	}

	/** 적은 중량 전체의 값. 알 수 없으면 모두 {@code null} */
	record Nutrition(Integer kcal, BigDecimal proteinG, BigDecimal carbsG, BigDecimal fatG) {
	}

	/** @return 물은 순서대로. 하루 횟수를 다 썼거나 Claude를 부르지 못했으면 오류 대신 빈 값을 준다 */
	List<Nutrition> estimateIfPossible(UUID userId, List<Food> foods);

}
