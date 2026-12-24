package dev.soebap.nutrition.application;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Objects;

import dev.soebap.nutrition.application.FoodEstimator.Estimate;

/**
 * 중량 전체의 영양. 추정할 수 없으면 모든 값이 {@code null}이다.
 *
 * @param understoodAs 적은 이름과 다르게 알아들은 이름. 그대로 알아들었으면 {@code null}
 * @param guessedGrams 중량을 받지 않아 짐작한 1인분. 중량을 받았으면 {@code null}
 */
public record FoodNutrition(String understoodAs, Integer guessedGrams, Integer kcal, BigDecimal proteinG,
		BigDecimal carbsG, BigDecimal fatG) {

	public static final FoodNutrition UNKNOWN = new FoodNutrition(null, null, null, null, null, null);

	/** 앱이 음식 하나에 저장할 수 있는 범위 */
	private static final int MAX_KCAL = 20_000;

	private static final BigDecimal MAX_NUTRIENT = new BigDecimal("999.9");

	private static final BigDecimal HUNDRED = BigDecimal.valueOf(100);

	/** 중량에 맞춘 계산은 모델에 맡기지 않고 여기서 한다. 앱이 저장할 수 없을 만큼 크면 추정하지 않은 것으로 본다. */
	static FoodNutrition of(FoodPortion food, Estimate estimate) {
		Per100g per100g = estimate.per100g();
		Integer guessed = (food.grams() == null) ? estimate.portionGrams() : null;
		int grams = (guessed != null) ? guessed : food.grams();
		FoodNutrition scaled = new FoodNutrition(food.differentName(estimate.understoodAs()), guessed,
				scale(per100g.kcal(), grams, 0).intValueExact(), scale(per100g.proteinG(), grams, 1),
				scale(per100g.carbsG(), grams, 1), scale(per100g.fatG(), grams, 1));
		boolean storable = scaled.kcal <= MAX_KCAL && scaled.proteinG.compareTo(MAX_NUTRIENT) <= 0
				&& scaled.carbsG.compareTo(MAX_NUTRIENT) <= 0 && scaled.fatG.compareTo(MAX_NUTRIENT) <= 0;
		return storable ? scaled : UNKNOWN;
	}

	private static BigDecimal scale(BigDecimal per100g, int grams, int decimals) {
		return per100g.multiply(BigDecimal.valueOf(grams)).divide(HUNDRED, decimals, RoundingMode.HALF_UP);
	}

	/** 100g의 영양 */
	public record Per100g(BigDecimal kcal, BigDecimal proteinG, BigDecimal carbsG, BigDecimal fatG) {

		/** 순수한 기름이 100g에 약 900kcal다. */
		private static final BigDecimal MAX_KCAL = BigDecimal.valueOf(900);

		/** 100g 안의 영양소는 100g을 넘을 수 없다. 반올림한 값이라 조금 넘는 것은 둔다. */
		private static final BigDecimal MAX_TOTAL = BigDecimal.valueOf(105);

		public Per100g {
			Objects.requireNonNull(kcal);
			Objects.requireNonNull(proteinG);
			Objects.requireNonNull(carbsG);
			Objects.requireNonNull(fatG);
		}

		boolean isPossible() {
			return kcal.signum() >= 0 && proteinG.signum() >= 0 && carbsG.signum() >= 0 && fatG.signum() >= 0
					&& kcal.compareTo(MAX_KCAL) <= 0 && proteinG.add(carbsG).add(fatG).compareTo(MAX_TOTAL) <= 0;
		}

	}

}
