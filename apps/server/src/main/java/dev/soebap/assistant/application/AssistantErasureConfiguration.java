package dev.soebap.assistant.application;

import dev.soebap.common.sync.RecordEraser;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 질문과 답을 지운다. 호출 기록에는 질문의 내용이 없고, 지우면 월 한도가 처음으로 돌아가므로 남긴다. */
@Configuration(proxyBeanMethods = false)
class AssistantErasureConfiguration {

	@Bean
	RecordEraser assistantEraser(JdbcClient jdbc) {
		return new RecordEraser(jdbc, "assistant_question");
	}

}
