package dev.soebap.assistant.application;

import java.math.BigDecimal;
import java.math.RoundingMode;

/**
 * 토큰 백만 개의 가격(달러).
 *
 * @param longPromptTokens 입력이 이보다 길면 요청 전체가 {@code longPromptFactor}배가 된다. 그런 규칙이 없으면 {@code null}
 */
public record ModelPrice(BigDecimal input, BigDecimal cacheWrite, BigDecimal cacheRead, BigDecimal output,
		Long longPromptTokens, BigDecimal longPromptFactor) {

	private static final BigDecimal MILLION = BigDecimal.valueOf(1_000_000);

	public BigDecimal cost(TokenUsage usage) {
		BigDecimal cost = input.multiply(BigDecimal.valueOf(usage.input()))
			.add(cacheWrite.multiply(BigDecimal.valueOf(usage.cacheWrite())))
			.add(cacheRead.multiply(BigDecimal.valueOf(usage.cacheRead())))
			.add(output.multiply(BigDecimal.valueOf(usage.output())));
		if (longPromptTokens != null && usage.prompt() > longPromptTokens) {
			cost = cost.multiply(longPromptFactor);
		}
		return cost.divide(MILLION, 6, RoundingMode.HALF_UP);
	}

}
