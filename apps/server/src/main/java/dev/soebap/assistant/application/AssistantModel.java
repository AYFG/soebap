package dev.soebap.assistant.application;

import dev.soebap.common.claude.TokenUsage;
import java.time.LocalDate;
import java.util.List;
import java.util.UUID;
import java.util.function.BiConsumer;

/** 질문에 답하는 것. 필요한 기록은 스스로 조회한다. */
public interface AssistantModel {

	/** @param date 질문한 날. "이번 주" 같은 말의 기준이다 */
	record Turn(LocalDate date, String question, String answer) {
	}

	/** @param meals 사용자가 먹었다고 말한 식단. 없으면 비어 있다 */
	record Answer(String text, List<MealSuggestion> meals) {
	}

	boolean isConfigured();

	/**
	 * @param history 이 대화의 앞선 질문과 답. 오래된 것부터
	 * @param onCall Claude를 부를 때마다 결과와 토큰 수를 받는다. 응답이 없었으면 토큰 수는 {@code null}
	 * @throws AssistantException 답을 얻지 못했을 때
	 */
	Answer answer(UUID userId, List<Turn> history, LocalDate today, String question,
			BiConsumer<String, TokenUsage> onCall);

}
