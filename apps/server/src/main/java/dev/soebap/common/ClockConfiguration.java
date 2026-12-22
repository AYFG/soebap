package dev.soebap.common;

import java.time.Clock;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
class ClockConfiguration {

	/** 지금 시각은 항상 이 시계로 얻는다. 테스트에서 시간을 바꿀 수 있다. */
	@Bean
	Clock clock() {
		return Clock.systemUTC();
	}

}
