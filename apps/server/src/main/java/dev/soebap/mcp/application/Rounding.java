package dev.soebap.mcp.application;

import java.math.BigDecimal;
import java.math.RoundingMode;

/** 응답에 넣을 때만 반올림한다. 값이 없으면 {@code null}을 그대로 둔다. */
final class Rounding {

	private Rounding() {
	}

	static Double round(Double value, int digits) {
		return (value == null) ? null
				: BigDecimal.valueOf(value).setScale(digits, RoundingMode.HALF_UP).doubleValue();
	}

	static Integer roundToInt(Double value) {
		return (value == null) ? null : (int) Math.round(value);
	}

}
