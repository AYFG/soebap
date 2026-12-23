package dev.soebap.common.claude;

import java.math.BigDecimal;
import java.util.Map;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

class ModelPriceTests {

	private static final ModelPrice PLAIN = new ModelPrice(new BigDecimal("2"), new BigDecimal("2.5"),
			new BigDecimal("0.1"), new BigDecimal("10"), null, null);

	private static final ModelPrice LONGER_COSTS_MORE = new ModelPrice(new BigDecimal("0.1"), new BigDecimal("0.125"),
			new BigDecimal("0.01"), new BigDecimal("0.5"), 100_000L, new BigDecimal("5"));

	@Test
	void 토큰_종류마다_다른_가격으로_더한다() {
		// 100×2 + 1000×2.5 + 2000×0.1 + 300×10 = 5900
		assertThat(PLAIN.cost(new TokenUsage(100, 1000, 2000, 300))).isEqualByComparingTo("0.0059");
	}

	@Test
	void 입력이_길면_요청_전체가_비싸진다() {
		assertThat(LONGER_COSTS_MORE.cost(new TokenUsage(0, 0, 100_000, 1000))).isEqualByComparingTo("0.0015");
		assertThat(LONGER_COSTS_MORE.cost(new TokenUsage(1, 0, 100_000, 1000))).isEqualByComparingTo("0.007501");
	}

	@Test
	void 가격을_모르는_모델은_쓸_수_없다() {
		ClaudePrices prices = new ClaudePrices(Map.of("known-model", PLAIN));
		assertThat(prices.of("known-model")).isEqualTo(PLAIN);
		assertThatIllegalArgumentException().isThrownBy(() -> prices.of("unknown-model"))
			.withMessageContaining("unknown-model");
		assertThatIllegalArgumentException().isThrownBy(() -> new ClaudePrices(null).of("known-model"));
	}

}
