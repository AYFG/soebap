package dev.soebap.nutrition.application;

import java.net.URI;
import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** 영양 추정 설정. API 키는 사진 분석과 같은 환경 변수 {@code SOEBAP_CLAUDE_API_KEY}로 받는다. */
@ConfigurationProperties("soebap.food-estimate")
public record FoodEstimateProperties(String apiKey, URI baseUrl, String model, int dailyLimit, int maxConcurrent,
		Duration timeout) {

	@Override
	public String toString() {
		return "FoodEstimateProperties[model=" + model + "]";
	}

}
