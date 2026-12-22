package dev.soebap.mcp.application;

import java.time.LocalDate;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatIllegalArgumentException;

class DateRangeTests {

	private static final LocalDate TODAY = LocalDate.parse("2030-01-28");

	@Test
	void 비우면_오늘까지의_기본_기간이다() {
		assertThat(DateRange.of(null, "", 7, 31, TODAY)).isEqualTo(new DateRange(TODAY.minusDays(6), TODAY));
		assertThat(DateRange.of(null, "2030-01-10", 7, 31, TODAY).from()).isEqualTo("2030-01-04");
	}

	@Test
	void 미래는_오늘까지로_줄인다() {
		assertThat(DateRange.of("2030-01-20", "2030-02-20", 7, 31, TODAY).to()).isEqualTo(TODAY);
	}

	@Test
	void 잘못된_기간은_이유를_알려준다() {
		assertThat(DateRange.of("2029-12-29", "2030-01-28", 7, 31, TODAY).days()).isEqualTo(31);
		assertThatIllegalArgumentException().isThrownBy(() -> DateRange.of("2029-12-28", null, 7, 31, TODAY))
			.withMessageContaining("31일까지");
		assertThatIllegalArgumentException().isThrownBy(() -> DateRange.of("2030-02-01", null, 7, 31, TODAY));
		assertThatIllegalArgumentException().isThrownBy(() -> DateRange.of("지난주", null, 7, 31, TODAY))
			.withMessageContaining("from");
	}

}
