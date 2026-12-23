package dev.soebap.assistant.web;

import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.UUID;

import dev.soebap.assistant.application.AssistantService;
import dev.soebap.assistant.application.AssistantService.Usage;
import dev.soebap.assistant.application.Question;
import dev.soebap.assistant.infra.QuestionStore.Conversation;
import dev.soebap.common.api.CurrentUser;
import dev.soebap.device.api.AuthenticatedDevice;
import dev.soebap.nutrition.api.FoodEstimateUsage;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.Valid;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/assistant")
class AssistantController {

	record AskQuestion(
			@NotNull @Schema(description = "앱이 만든다. 같은 질문을 다시 보낼 때는 같은 값을 쓴다") UUID id,
			@NotNull @Schema(description = "앱이 만든다. 이어서 물을 때는 앞선 질문과 같은 값을 쓴다") UUID conversationId,
			@NotBlank @Size(min = 1, max = 1000) String question) {
	}

	record ConversationList(@NotNull List<@NotNull Conversation> conversations) {
	}

	record ConversationDetail(@NotNull List<@NotNull Question> questions) {
	}

	record AssistantUsage(@Schema(description = "서버에 API 키가 있는지") @NotNull Boolean configured,
			@NotNull @Schema(example = "2030-01") String month, @NotNull Long questions,
			@NotNull @Schema(description = "캐시에 쓰고 읽은 것까지 더한 값") Long inputTokens, @NotNull Long outputTokens,
			@NotNull BigDecimal costUsd, @NotNull BigDecimal limitUsd,
			@NotNull @Schema(description = "다음 달이 시작하는 시각") Instant resetsAt,
			@NotNull @Schema(description = "음식의 영양 추정. 위의 합계와 한도에는 들어가지 않는다") FoodEstimateUsage.Total foodEstimates) {

		static AssistantUsage of(Usage usage) {
			return new AssistantUsage(usage.configured(), usage.month().toString(), usage.total().questions(),
					usage.total().inputTokens(), usage.total().outputTokens(), usage.total().costUsd(),
					usage.limitUsd(), usage.resetsAt(), usage.foodEstimates());
		}

	}

	private final AssistantService service;

	AssistantController(AssistantService service) {
		this.service = service;
	}

	@Operation(operationId = "askQuestion", summary = "기록에 대해 묻고 답을 받는다. 최대 90초가 걸린다")
	@PostMapping("/questions")
	Question ask(@AuthenticationPrincipal AuthenticatedDevice device, @Valid @RequestBody AskQuestion body) {
		return service.ask(device, body.id(), body.conversationId(), body.question().strip());
	}

	@Operation(operationId = "listConversations", summary = "최근 대화 50개")
	@GetMapping("/conversations")
	ConversationList conversations(@AuthenticationPrincipal CurrentUser user) {
		return new ConversationList(service.conversations(user.userId()));
	}

	@Operation(operationId = "getConversation", summary = "대화 하나의 질문과 답. 오래된 것부터")
	@GetMapping("/conversations/{id}")
	ConversationDetail conversation(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID id) {
		return new ConversationDetail(service.conversation(user.userId(), id));
	}

	@Operation(operationId = "deleteConversation", summary = "대화 하나의 질문과 답을 지운다. 이미 없어도 204다")
	@DeleteMapping("/conversations/{id}")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void deleteConversation(@AuthenticationPrincipal CurrentUser user, @PathVariable UUID id) {
		service.deleteConversation(user.userId(), id);
	}

	@Operation(operationId = "getAssistantUsage", summary = "이번 달 사용량과 한도. 음식의 영양 추정 사용량도 함께 준다")
	@GetMapping("/usage")
	AssistantUsage usage(@AuthenticationPrincipal CurrentUser user) {
		return AssistantUsage.of(service.usage(user.userId()));
	}

}
