/** 앱에서 묻고 답하기. Claude API를 부르고, 기록은 조회 도구로만 읽는다. 식단에서는 음식 추정의 사용량만 가져온다. */
@ApplicationModule(displayName = "묻고 답하기",
		allowedDependencies = { "common::api", "common::claude", "common::sync", "mcp::api", "nutrition::api" })
package dev.soebap.assistant;

import org.springframework.modulith.ApplicationModule;
