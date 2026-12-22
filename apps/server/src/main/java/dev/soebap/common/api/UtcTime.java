package dev.soebap.common.api;

import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;

/**
 * JDBC로 직접 읽고 쓰는 {@code datetime} 열의 시각. {@code java.sql.Timestamp}를 넘기면 드라이버가 서버 컴퓨터의 시간대로
 * 바꿔 적으므로, UTC로 정해 둔 값을 넘긴다.
 */
public final class UtcTime {

	private UtcTime() {
	}

	public static LocalDateTime toColumn(Instant instant) {
		return LocalDateTime.ofInstant(instant, ZoneOffset.UTC);
	}

	public static Instant fromColumn(LocalDateTime column) {
		return column.toInstant(ZoneOffset.UTC);
	}

}
