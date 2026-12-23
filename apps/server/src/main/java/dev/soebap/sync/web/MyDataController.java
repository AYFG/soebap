package dev.soebap.sync.web;

import dev.soebap.common.api.CurrentUser;
import dev.soebap.sync.application.MyDataEraser;
import io.swagger.v3.oas.annotations.Operation;

import org.springframework.http.HttpStatus;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
class MyDataController {

	private final MyDataEraser eraser;

	MyDataController(MyDataEraser eraser) {
		this.eraser = eraser;
	}

	@Operation(operationId = "eraseMyData", summary = "서버에 있는 내 기록과 질문을 모두 지우고 이 휴대폰의 연결을 끊는다. 되돌릴 수 없다")
	@DeleteMapping("/api/v1/my-data")
	@ResponseStatus(HttpStatus.NO_CONTENT)
	void erase(@AuthenticationPrincipal CurrentUser user) {
		eraser.erase(user.userId());
	}

}
