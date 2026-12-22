package dev.soebap.sync.api;

import java.time.Instant;
import java.util.UUID;

/**
 * 휴대폰이 보낸 변경분을 모두 처리했다. 무엇이 바뀌었는지는 담지 않는다.
 * @param uploadedAt {@link SyncStatus}의 마지막 동기화 시각과 같은 값. 밀리초까지
 */
public record RecordsUploaded(UUID userId, Instant uploadedAt) {
}
