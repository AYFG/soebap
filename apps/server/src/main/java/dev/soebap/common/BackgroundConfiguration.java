package dev.soebap.common;

import org.springframework.context.annotation.Configuration;
import org.springframework.scheduling.annotation.EnableAsync;
import org.springframework.scheduling.annotation.EnableScheduling;

/** 요청과 따로 뒤에서 하는 일({@code @Scheduled}, {@code @Async})을 켠다. */
@Configuration(proxyBeanMethods = false)
@EnableScheduling
@EnableAsync
class BackgroundConfiguration {

}
