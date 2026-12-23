/** 앱에서 묻고 답하기. Claude API를 부르고, 기록은 조회 도구로만 읽는다. */
@ApplicationModule(displayName = "묻고 답하기", allowedDependencies = { "common::api", "mcp::api" })
package dev.soebap.assistant;

import org.springframework.modulith.ApplicationModule;
