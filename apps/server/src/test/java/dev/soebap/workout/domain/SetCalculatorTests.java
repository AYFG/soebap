package dev.soebap.workout.domain;

import java.util.List;
import java.util.stream.Stream;

import dev.soebap.support.Fixtures;
import dev.soebap.workout.domain.SetCalculator.PerformedSet;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.TestFactory;
import tools.jackson.databind.JsonNode;

/** 앱과 같은 테스트 데이터로 검사한다. */
class SetCalculatorTests {

	@TestFactory
	Stream<DynamicTest> 세트의_추정_1RM() {
		return Fixtures.tests("estimated-one-rep-max.json", "sets",
				input -> SetCalculator.estimatedOneRepMax(set(input)));
	}

	@TestFactory
	Stream<DynamicTest> 그날의_추정_1RM() {
		return Fixtures.tests("estimated-one-rep-max.json", "days", input -> SetCalculator.bestOneRepMax(sets(input)));
	}

	@TestFactory
	Stream<DynamicTest> 세트의_볼륨() {
		return Fixtures.tests("volume.json", "sets", input -> SetCalculator.volume(set(input)));
	}

	@TestFactory
	Stream<DynamicTest> 볼륨의_합() {
		return Fixtures.tests("volume.json", "totals", input -> SetCalculator.totalVolume(sets(input)));
	}

	private static PerformedSet set(JsonNode input) {
		return Fixtures.MAPPER.treeToValue(input, PerformedSet.class);
	}

	private static List<PerformedSet> sets(JsonNode input) {
		return input.valueStream().map(SetCalculatorTests::set).toList();
	}

}
