package dev.soebap;

import org.junit.jupiter.api.Test;

import org.springframework.modulith.core.ApplicationModules;

/** 모듈 간 참조 규칙. 순환이 있거나, 허용하지 않은 모듈이나 공개하지 않은 패키지를 참조하면 실패한다. */
class ModuleStructureTests {

	@Test
	void 모듈은_정해진_방향으로만_참조한다() {
		ApplicationModules.of(SoebapApplication.class).verify();
	}

}
