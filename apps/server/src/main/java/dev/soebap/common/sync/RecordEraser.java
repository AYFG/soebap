package dev.soebap.common.sync;

import java.util.List;
import java.util.UUID;

import org.springframework.jdbc.core.simple.JdbcClient;

/** 모듈 하나가 가진 한 사용자의 기록을 지운다. 모듈마다 빈으로 등록하면 '내 기록 모두 지우기'가 모아서 부른다. */
public class RecordEraser {

	private final JdbcClient jdbc;

	private final List<String> tables;

	/** @param tables {@code user_id}가 있는 테이블. 외래 키 때문에 딸린 기록을 먼저 적는다 */
	public RecordEraser(JdbcClient jdbc, String... tables) {
		this.jdbc = jdbc;
		this.tables = List.of(tables);
	}

	public void erase(UUID userId) {
		for (String table : tables) {
			jdbc.sql("delete from " + table + " where user_id = :user").param("user", userId).update();
		}
	}

}
