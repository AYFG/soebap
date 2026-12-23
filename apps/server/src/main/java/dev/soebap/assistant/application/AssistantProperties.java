package dev.soebap.assistant.application;

import java.math.BigDecimal;
import java.net.URI;
import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 묻고 답하기 설정. API 키는 사진 분석과 같은 환경 변수 {@code SOEBAP_CLAUDE_API_KEY}로 받는다.
 *
 * @param timeout 질문 하나에 쓰는 전체 시간. Claude를 여러 번 불러도 이 안에 끝낸다
 */
@ConfigurationProperties("soebap.assistant")
public record AssistantProperties(String apiKey, URI baseUrl, String model, String effort, BigDecimal monthlyLimitUsd,
		int maxConcurrent, Duration timeout) {

	@Override
	public String toString() {
		return "AssistantProperties[model=" + model + "]";
	}

}
