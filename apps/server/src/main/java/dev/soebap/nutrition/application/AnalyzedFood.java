package dev.soebap.nutrition.application;

import java.math.BigDecimal;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

/** 사진에서 찾은 음식 하나. 앱이 그대로 끼니의 음식으로 저장할 수 있게 범위를 맞춘다. */
public record AnalyzedFood(
		@NotBlank @Size(max = 100) String name,
		@NotBlank @Size(max = 50) String amount,
		@NotNull @Min(0) @Max(20000) Integer kcal,
		@NotNull @DecimalMin("0") @Digits(integer = 3, fraction = 1) BigDecimal proteinG,
		@NotNull @DecimalMin("0") @Digits(integer = 3, fraction = 1) BigDecimal carbsG,
		@NotNull @DecimalMin("0") @Digits(integer = 3, fraction = 1) BigDecimal fatG,
		@NotNull Confidence confidence) {

	public enum Confidence {

		HIGH, MEDIUM, LOW

	}

}
