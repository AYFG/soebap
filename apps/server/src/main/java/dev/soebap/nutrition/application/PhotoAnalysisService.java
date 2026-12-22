package dev.soebap.nutrition.application;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Semaphore;

import dev.soebap.common.api.ApiException;
import dev.soebap.common.api.TooManyAttemptsException;
import dev.soebap.nutrition.application.MealPhotoAnalyzer.Result;
import dev.soebap.nutrition.application.PhotoAnalysisException.Reason;
import dev.soebap.nutrition.infra.PhotoAnalysisLog;
import dev.soebap.nutrition.infra.PhotoAnalysisLog.Status;
import jakarta.validation.Validator;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * 횟수를 적고, 분석하고, 결과를 적는다. 분석은 최대 30초가 걸리므로 이 클래스에는 트랜잭션을 걸지 않는다. 걸면 그동안 DB
 * 연결을 하나 붙잡아 동기화까지 막힌다.
 */
@Service
@EnableConfigurationProperties(PhotoAnalysisProperties.class)
public class PhotoAnalysisService {

	private static final Logger log = LoggerFactory.getLogger(PhotoAnalysisService.class);

	private static final int MAX_FOODS = 50;

	private static final Duration BUSY_RETRY = Duration.ofSeconds(10);

	private final MealPhotoAnalyzer analyzer;

	private final PhotoAnalysisLog records;

	private final PhotoAnalysisProperties properties;

	private final Validator validator;

	private final Clock clock;

	private final ZoneId zone;

	private final Semaphore running;

	PhotoAnalysisService(MealPhotoAnalyzer analyzer, PhotoAnalysisLog records, PhotoAnalysisProperties properties,
			Validator validator, Clock clock, @Value("${soebap.time-zone}") ZoneId zone) {
		this.analyzer = analyzer;
		this.records = records;
		this.properties = properties;
		this.validator = validator;
		this.clock = clock;
		this.zone = zone;
		this.running = new Semaphore(properties.maxConcurrent());
	}

	public List<AnalyzedFood> analyze(UUID userId, byte[] jpeg) {
		if (!isJpeg(jpeg)) {
			throw new ApiException(HttpStatus.BAD_REQUEST, "INVALID_REQUEST", "JPEG 사진이 아닙니다.");
		}
		if (!running.tryAcquire()) {
			throw new TooManyAttemptsException("ANALYSIS_BUSY", "다른 사진을 분석하고 있습니다.", BUSY_RETRY);
		}
		try {
			return analyzeCounted(userId, jpeg);
		}
		finally {
			running.release();
		}
	}

	private List<AnalyzedFood> analyzeCounted(UUID userId, byte[] jpeg) {
		UUID id = start(userId);
		try {
			Result result = analyzer.analyze(jpeg);
			if (!isValid(result.foods())) {
				throw new PhotoAnalysisException(Reason.FAILED, "값이 정한 범위를 벗어남", result.usage());
			}
			records.finish(id, Status.SUCCEEDED, result.usage());
			return result.foods();
		}
		catch (PhotoAnalysisException ex) {
			log.warn("사진 분석 실패: {} ({})", ex.reason(), ex.getMessage());
			records.finish(id, Status.valueOf(ex.reason().name()), ex.usage());
			throw toApiException(ex.reason());
		}
	}

	private UUID start(UUID userId) {
		Instant now = clock.instant();
		LocalDate today = LocalDate.ofInstant(now, zone);
		return records.start(userId, today, now, properties.model(), properties.dailyLimit())
			.orElseThrow(() -> new TooManyAttemptsException("DAILY_LIMIT_REACHED", "오늘 분석할 수 있는 사진 수를 넘었습니다.",
					Duration.between(now, today.plusDays(1).atStartOfDay(zone))));
	}

	private boolean isValid(List<AnalyzedFood> foods) {
		return foods.size() <= MAX_FOODS && foods.stream().allMatch(food -> validator.validate(food).isEmpty());
	}

	private static boolean isJpeg(byte[] bytes) {
		return bytes.length > 3 && bytes[0] == (byte) 0xFF && bytes[1] == (byte) 0xD8 && bytes[2] == (byte) 0xFF;
	}

	private static ApiException toApiException(Reason reason) {
		return switch (reason) {
			case FAILED -> new ApiException(HttpStatus.BAD_GATEWAY, "ANALYSIS_FAILED", "사진을 분석하지 못했습니다.");
			case TIMED_OUT -> new ApiException(HttpStatus.GATEWAY_TIMEOUT, "ANALYSIS_TIMEOUT", "분석이 제시간에 끝나지 않았습니다.");
			case UNAVAILABLE ->
				new ApiException(HttpStatus.SERVICE_UNAVAILABLE, "ANALYSIS_UNAVAILABLE", "지금은 사진을 분석할 수 없습니다.");
		};
	}

}
