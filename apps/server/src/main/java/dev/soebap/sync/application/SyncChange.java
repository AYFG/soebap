package dev.soebap.sync.application;

import tools.jackson.databind.JsonNode;

/**
 * 휴대폰이 보낸 그대로의 기록. 하나가 잘못돼도 나머지를 처리해야 하므로 여기서는 값을 검사하지 않는다.
 */
public record SyncChange(String type, String id, Long revision, Boolean deleted, JsonNode data) {
}
