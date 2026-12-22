package dev.soebap.body.domain;

import java.time.LocalDate;
import java.util.stream.Stream;

import dev.soebap.body.domain.BodyWeightAverage.DailyWeight;
import dev.soebap.support.Fixtures;
import org.junit.jupiter.api.DynamicTest;
import org.junit.jupiter.api.TestFactory;

/** 앱과 같은 테스트 데이터로 검사한다. */
class BodyWeightAverageTests {

	@TestFactory
	Stream<DynamicTest> 체중_7일_평균() {
		return Fixtures.tests("body-weight-average.json", "cases",
				input -> BodyWeightAverage.at(LocalDate.parse(input.required("asOf").stringValue()),
						input.required("records")
							.valueStream()
							.map(record -> Fixtures.MAPPER.treeToValue(record, DailyWeight.class))
							.toList()));
	}

}
