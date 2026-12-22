/** 변경분 수신과 전체 복원. 어떤 업무 모듈이 있는지 모르고 {@code SyncHandler}만 안다. */
@ApplicationModule(displayName = "동기화", allowedDependencies = { "common::api", "common::sync" })
package dev.soebap.sync;

import org.springframework.modulith.ApplicationModule;
