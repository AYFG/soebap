/** Claude용 조회 도구. 계산은 업무 모듈이 하고, 여기서는 모아서 설명을 붙인다. */
@ApplicationModule(displayName = "Claude 조회",
		allowedDependencies = { "common::api", "workout::api", "nutrition::api", "body::api", "report::api", "sync::api" })
package dev.soebap.mcp;

import org.springframework.modulith.ApplicationModule;
