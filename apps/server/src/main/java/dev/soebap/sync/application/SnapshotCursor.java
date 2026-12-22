package dev.soebap.sync.application;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.UUID;

import dev.soebap.common.api.ApiException;

import org.springframework.http.HttpStatus;

/** 전체 복원에서 어디까지 내보냈는지. 앱이 값에 기대지 않도록 의미를 알 수 없는 글자로 바꿔서 준다. */
record SnapshotCursor(String type, UUID afterId) {

	/** 모든 id보다 앞서는 값 */
	static final UUID BEFORE_FIRST = new UUID(0, 0);

	String encode() {
		return Base64.getUrlEncoder()
			.withoutPadding()
			.encodeToString((type + ":" + afterId).getBytes(StandardCharsets.UTF_8));
	}

	static SnapshotCursor decode(String cursor) {
		try {
			String[] parts = new String(Base64.getUrlDecoder().decode(cursor), StandardCharsets.UTF_8).split(":", 2);
			return new SnapshotCursor(parts[0], UUID.fromString(parts[1]));
		}
		catch (IllegalArgumentException | ArrayIndexOutOfBoundsException ex) {
			throw invalid();
		}
	}

	static ApiException invalid() {
		return new ApiException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "cursor가 올바르지 않습니다.");
	}

}
