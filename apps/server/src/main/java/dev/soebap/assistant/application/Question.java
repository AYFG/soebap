package dev.soebap.assistant.application;

import java.time.Instant;
import java.util.UUID;

import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

/** 질문 하나와 그 답. */
public record Question(@NotNull UUID id, @NotNull UUID conversationId, @NotNull String question,
		@NotNull Status status, @Schema(description = "ANSWERED일 때만 있다. 마크다운이 아닌 일반 글", types = { "string", "null" }) String answer,
		@NotNull Instant askedAt) {

	public enum Status {

		RUNNING, ANSWERED, FAILED

	}

}
