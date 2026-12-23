/** 주간 요약의 조회 모델. 업무 모듈의 기록을 모아 계산하고, 끝난 주는 미리 계산해 둔다. */
@ApplicationModule(displayName = "주간 요약",
		allowedDependencies = { "common::api", "common::sync", "workout::api", "nutrition::api", "body::api", "sync::api" })
package dev.soebap.report;

import org.springframework.modulith.ApplicationModule;
