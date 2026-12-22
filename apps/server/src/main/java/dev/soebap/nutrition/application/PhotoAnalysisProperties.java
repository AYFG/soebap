package dev.soebap.nutrition.application;

import java.net.URI;
import java.time.Duration;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** 사진 분석 설정. API 키는 환경 변수 {@code SOEBAP_CLAUDE_API_KEY}로 받는다. */
@ConfigurationProperties("soebap.photo-analysis")
public record PhotoAnalysisProperties(String apiKey, URI baseUrl, String model, int dailyLimit, int maxConcurrent,
		Duration timeout) {

	@Override
	public String toString() {
		return "PhotoAnalysisProperties[model=" + model + "]";
	}

}
