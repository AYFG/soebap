package dev.soebap.nutrition.web;

import java.util.List;

import dev.soebap.common.api.CurrentUser;
import dev.soebap.nutrition.application.AnalyzedFood;
import dev.soebap.nutrition.application.PhotoAnalysisService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.media.Content;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

import org.springframework.http.MediaType;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

@RestController
class MealAnalysisController {

	record MealAnalysis(@NotNull List<@NotNull AnalyzedFood> foods) {
	}

	private final PhotoAnalysisService service;

	MealAnalysisController(PhotoAnalysisService service) {
		this.service = service;
	}

	/** 사진을 본문에 그대로 받는다. 여러 부분으로 나눈 양식(multipart)과 달리 임시 파일이 생기지 않는다. 형식은 헤더 대신 내용으로 확인한다. */
	@Operation(operationId = "analyzeMealPhoto", summary = "음식 사진 한 장을 분석한다. 결과는 저장하지 않는다",
			requestBody = @io.swagger.v3.oas.annotations.parameters.RequestBody(required = true,
					content = @Content(mediaType = MediaType.IMAGE_JPEG_VALUE,
							schema = @Schema(type = "string", format = "binary"))))
	@PostMapping("/api/v1/meal-analyses")
	MealAnalysis analyze(@AuthenticationPrincipal CurrentUser user, @RequestBody byte[] photo) {
		return new MealAnalysis(service.analyze(user.userId(), photo));
	}

}
