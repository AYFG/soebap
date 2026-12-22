package dev.soebap.nutrition.application;

import java.util.List;

/** 음식 사진에서 음식을 찾는다. 외부 서비스를 부르므로 느리고, 실패할 수 있고, 돈이 든다. */
public interface MealPhotoAnalyzer {

	record Result(List<AnalyzedFood> foods, TokenUsage usage) {
	}

	record TokenUsage(long inputTokens, long outputTokens) {
	}

	/**
	 * @param jpeg 줄인 JPEG 사진
	 * @return 찾은 음식. 음식이 없으면 비어 있다. 값의 범위는 부르는 쪽이 확인한다.
	 * @throws PhotoAnalysisException 결과를 얻지 못했을 때
	 */
	Result analyze(byte[] jpeg);

}
