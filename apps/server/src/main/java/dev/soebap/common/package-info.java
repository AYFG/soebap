/** 모든 모듈이 함께 쓰는 것: 오류 형식, 시도 제한, 현재 사용자, 동기화 계약. 다른 모듈을 참조하지 않는다. */
@ApplicationModule(displayName = "공통", allowedDependencies = {})
package dev.soebap.common;

import org.springframework.modulith.ApplicationModule;
