package dev.soebap.report.application;

import dev.soebap.common.sync.RecordEraser;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 미리 계산해 둔 요약을 지운다. */
@Configuration(proxyBeanMethods = false)
class ReportErasureConfiguration {

	@Bean
	RecordEraser reportEraser(JdbcClient jdbc) {
		return new RecordEraser(jdbc, "report_weekly_summary", "report_weekly_build");
	}

}
