package dev.soebap.sync.application;

import dev.soebap.common.sync.RecordEraser;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 마지막 동기화 시각도 기록과 함께 지운다. */
@Configuration(proxyBeanMethods = false)
class SyncErasureConfiguration {

	@Bean
	RecordEraser syncEraser(JdbcClient jdbc) {
		return new RecordEraser(jdbc, "sync_status");
	}

}
