package dev.soebap.device.application;

import dev.soebap.common.sync.RecordEraser;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.jdbc.core.simple.JdbcClient;

/** 기록을 모두 지우면 등록한 휴대폰도 지운다. 남겨 두면 휴대폰이 기록을 다시 올린다. */
@Configuration(proxyBeanMethods = false)
class DeviceErasureConfiguration {

	@Bean
	RecordEraser deviceEraser(JdbcClient jdbc) {
		return new RecordEraser(jdbc, "device", "device_pairing_code");
	}

}
