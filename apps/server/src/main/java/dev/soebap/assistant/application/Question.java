package dev.soebap.assistant.application;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import com.fasterxml.jackson.annotation.JsonInclude;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

/** 질문 하나와 그 답. */
public record Question(@NotNull UUID id, @NotNull UUID conversationId, @NotNull String question,
		@NotNull Status status, @Schema(description = "ANSWERED일 때만 있다. 마크다운이 아닌 일반 글", types = { "string", "null" }) String answer,
		@NotNull Instant askedAt,
		@JsonInclude(JsonInclude.Include.NON_NULL) @Schema(
				description = "먹은 음식을 말했을 때만 있다. 저장한 것이 아니므로 사용자가 확인하면 앱이 저장한다") List<@NotNull MealSuggestion> mealSuggestions) {

	public enum Status {

		RUNNING, ANSWERED, FAILED

	}

}
