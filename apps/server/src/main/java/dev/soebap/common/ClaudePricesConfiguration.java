package dev.soebap.common;

import dev.soebap.common.claude.ClaudePrices;

import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.context.annotation.Configuration;

@Configuration(proxyBeanMethods = false)
@EnableConfigurationProperties(ClaudePrices.class)
class ClaudePricesConfiguration {

}
