package dev.soebap.sync.application;

import tools.jackson.databind.JsonNode;

/**
 * 휴대폰이 보낸 그대로의 기록. 하나가 잘못돼도 나머지를 처리해야 하므로 여기서는 값을 검사하지 않는다. 숫자나 참·거짓이 아닌 값이
 * 와도 요청 전체가 실패하지 않게 {@link JsonNode}로 받는다.
 */
public record SyncChange(String type, String id, JsonNode revision, JsonNode deleted, JsonNode data) {

	/** 읽을 수 없으면 0. 올바른 revision은 1부터다. */
	long revisionOrZero() {
		return (revision != null && revision.isIntegralNumber() && revision.canConvertToLong()) ? revision.longValue()
				: 0;
	}

}
