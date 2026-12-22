package dev.soebap.body.api;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDate;

import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;

/** 하루의 체중 */
public record BodyWeightData(
		@NotNull LocalDate date,
		@NotNull @DecimalMin("1") @Digits(integer = 3, fraction = 2) BigDecimal weightKg,
		Instant measuredAt) {

}
