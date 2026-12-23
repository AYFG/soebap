package dev.soebap.assistant.application;

import java.math.BigDecimal;
import java.net.URI;
import java.time.Duration;
import java.util.Map;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * 묻고 답하기 설정. API 키는 사진 분석과 같은 환경 변수 {@code SOEBAP_CLAUDE_API_KEY}로 받는다.
 *
 * @param timeout 질문 하나에 쓰는 전체 시간. Claude를 여러 번 불러도 이 안에 끝낸다
 * @param prices 모델 ID별 가격. 한도를 금액으로 재므로 쓰는 모델의 가격이 반드시 있어야 한다
 */
@ConfigurationProperties("soebap.assistant")
public record AssistantProperties(String apiKey, URI baseUrl, String model, String effort, BigDecimal monthlyLimitUsd,
		int maxConcurrent, Duration timeout, Map<String, ModelPrice> prices) {

	public AssistantProperties {
		if (prices == null || !prices.containsKey(model)) {
			throw new IllegalArgumentException("soebap.assistant.prices에 %s의 가격이 없습니다".formatted(model));
		}
	}

	public ModelPrice price() {
		return prices.get(model);
	}

	@Override
	public String toString() {
		return "AssistantProperties[model=" + model + "]";
	}

}
