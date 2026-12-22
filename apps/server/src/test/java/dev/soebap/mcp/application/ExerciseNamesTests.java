package dev.soebap.mcp.application;

import java.util.List;

import org.junit.jupiter.api.Test;

import static org.assertj.core.api.Assertions.assertThat;

class ExerciseNamesTests {

	private final ExerciseNames names = new ExerciseNames(
			List.of("벤치프레스", "인클라인 벤치프레스", "덤벨 숄더프레스", "풀업", "T바 로우"));

	@Test
	void 띄어쓰기와_대소문자는_구분하지_않는다() {
		assertThat(names.find("벤치 프레스")).contains("벤치프레스");
		assertThat(names.find("t바로우")).contains("T바 로우");
		assertThat(names.find("벤치")).isEmpty();
	}

	@Test
	void 비슷한_이름부터_보여준다() {
		assertThat(names.similarTo("벤치")).containsExactly("벤치프레스", "인클라인 벤치프레스");
		assertThat(names.similarTo("스쿼트")).isEmpty();
	}

}
