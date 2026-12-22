package dev.soebap.support;

import java.nio.file.Path;
import java.util.stream.Stream;

import org.junit.jupiter.api.DynamicTest;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.within;

/** 앱과 함께 쓰는 저장소 루트의 fixtures를 읽어 항목마다 테스트를 만든다. */
public final class Fixtures {

	public static final JsonMapper MAPPER = JsonMapper.builder().build();

	@FunctionalInterface
	public interface Calculation {

		Double calculate(JsonNode input);

	}

	private Fixtures() {
	}

	public static Path repositoryRoot() {
		return Path.of(System.getProperty("soebap.repo-root"));
	}

	public static Stream<DynamicTest> tests(String file, String section, Calculation calculation) {
		JsonNode root = MAPPER.readTree(repositoryRoot().resolve("fixtures").resolve(file).toFile());
		double tolerance = root.required("tolerance").doubleValue();
		JsonNode cases = root.required(section);
		assertThat(cases).isNotEmpty();
		return cases.valueStream()
			.map(testCase -> DynamicTest.dynamicTest(testCase.required("name").stringValue(), () -> {
				Double actual = calculation.calculate(testCase.required("input"));
				JsonNode expected = testCase.required("expected");
				if (expected.isNull()) {
					assertThat(actual).isNull();
				}
				else {
					assertThat(actual).isCloseTo(expected.doubleValue(), within(tolerance));
				}
			}));
	}

}
