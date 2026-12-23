/** 변경분 수신, 전체 복원, 모두 지우기. 어떤 업무 모듈이 있는지 모르고 {@code SyncHandler}만 안다. 기기는 연결이 살아 있는지만 확인한다. */
@ApplicationModule(displayName = "동기화", allowedDependencies = { "common::api", "common::sync", "device::api" })
package dev.soebap.sync;

import org.springframework.modulith.ApplicationModule;
