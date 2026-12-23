package dev.soebap.common.claude;

import java.util.Map;

import org.springframework.boot.context.properties.ConfigurationProperties;

/** 모델 ID별 가격. 금액으로 한도를 재거나 사용량을 보여 주므로 쓰는 모델의 가격이 반드시 있어야 한다. */
@ConfigurationProperties("soebap.claude")
public record ClaudePrices(Map<String, ModelPrice> prices) {

	public ModelPrice of(String model) {
		ModelPrice price = (prices != null) ? prices.get(model) : null;
		if (price == null) {
			throw new IllegalArgumentException("soebap.claude.prices에 %s의 가격이 없습니다".formatted(model));
		}
		return price;
	}

}
