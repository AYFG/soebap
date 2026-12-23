package dev.soebap.sync.application;

import java.lang.reflect.RecordComponent;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.Comparator;
import java.util.Set;
import java.util.stream.Collectors;

import dev.soebap.common.sync.RejectionCode;
import dev.soebap.common.sync.SyncRejectedException;
import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validator;
import tools.jackson.core.JacksonException;
import tools.jackson.databind.DatabindException;
import tools.jackson.databind.DeserializationFeature;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.MapperFeature;
import tools.jackson.databind.json.JsonMapper;

import org.springframework.stereotype.Component;
import org.springframework.util.ReflectionUtils;

/** {@code data}를 종류별 모양으로 바꾸고 검사한다. 거절 이유에는 필드 이름만 넣고 값은 넣지 않는다. */
@Component
class SyncDataReader {

	private static final LocalDate FIRST_DAY = LocalDate.of(1900, 1, 1);

	private static final LocalDate LAST_DAY = LocalDate.of(9999, 12, 31);

	private static final Instant FIRST_TIME = FIRST_DAY.atStartOfDay(ZoneOffset.UTC).toInstant();

	private static final Instant END_TIME = LAST_DAY.plusDays(1).atStartOfDay(ZoneOffset.UTC).toInstant();

	private final JsonMapper strictMapper;

	private final Validator validator;

	SyncDataReader(JsonMapper jsonMapper, Validator validator) {
		// 모르는 필드를 조용히 버리거나 "60"을 60으로 바꿔 받으면 앱의 실수를 알 수 없다.
		this.strictMapper = jsonMapper.rebuild()
			.enable(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES)
			.disable(DeserializationFeature.ACCEPT_FLOAT_AS_INT)
			.disable(MapperFeature.ALLOW_COERCION_OF_SCALARS)
			.build();
		this.validator = validator;
	}

	<D> D read(JsonNode data, Class<D> type) {
		if (data == null || !data.isObject()) {
			throw invalid("data: 값이 필요합니다");
		}
		D value;
		try {
			value = strictMapper.treeToValue(data, type);
		}
		catch (DatabindException ex) {
			throw invalid(pathOf(ex) + ": 형식이 올바르지 않거나 모르는 필드입니다");
		}
		catch (JacksonException ex) {
			throw invalid("data: 형식이 올바르지 않습니다");
		}
		Set<ConstraintViolation<D>> violations = validator.validate(value);
		if (!violations.isEmpty()) {
			throw invalid(violations.stream()
				.sorted(Comparator.comparing(violation -> violation.getPropertyPath().toString()))
				.map(violation -> violation.getPropertyPath() + ": " + violation.getMessage())
				.collect(Collectors.joining(", ")));
		}
		checkYears(value);
		return value;
	}

	/** 네 자리를 벗어난 연도는 DB에 다른 날짜로 저장된다. 저장했다고 답하면 사본이 달라진 것을 알 수 없다. */
	private static void checkYears(Object data) {
		for (RecordComponent field : data.getClass().getRecordComponents()) {
			boolean valid = switch (ReflectionUtils.invokeMethod(field.getAccessor(), data)) {
				case LocalDate date -> !date.isBefore(FIRST_DAY) && !date.isAfter(LAST_DAY);
				case Instant time -> !time.isBefore(FIRST_TIME) && time.isBefore(END_TIME);
				case null, default -> true;
			};
			if (!valid) {
				throw invalid(field.getName() + ": 1900년부터 9999년까지여야 합니다");
			}
		}
	}

	private static String pathOf(DatabindException exception) {
		String path = exception.getPath()
			.stream()
			.map(reference -> String.valueOf(reference.getPropertyName()))
			.collect(Collectors.joining("."));
		return path.isEmpty() ? "data" : path;
	}

	private static SyncRejectedException invalid(String message) {
		return new SyncRejectedException(RejectionCode.INVALID_DATA, message);
	}

}
