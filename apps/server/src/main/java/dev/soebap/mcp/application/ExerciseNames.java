package dev.soebap.mcp.application;

import java.util.Comparator;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Optional;
import java.util.Set;

/** 종목 이름 찾기. "벤치 프레스"처럼 띄어쓰기나 대소문자만 다르면 같은 이름으로 본다. */
class ExerciseNames {

	private static final int MAX_CANDIDATES = 5;

	private final List<String> names;

	ExerciseNames(List<String> names) {
		this.names = names;
	}

	Optional<String> find(String text) {
		return names.stream()
			.filter(text::equals)
			.findFirst()
			.or(() -> names.stream().filter(name -> normalize(name).equals(normalize(text))).findFirst());
	}

	/** 두 글자씩 겹치는 정도가 큰 순서. 겹치는 것이 없으면 비어 있다. */
	List<String> similarTo(String text) {
		return names.stream()
			.filter(name -> similarity(name, text) > 0)
			.sorted(Comparator.comparingDouble((String name) -> similarity(name, text)).reversed())
			.limit(MAX_CANDIDATES)
			.toList();
	}

	private static double similarity(String left, String right) {
		Set<String> pairs = pairs(left);
		Set<String> others = pairs(right);
		int total = pairs.size() + others.size();
		pairs.retainAll(others);
		return (total == 0) ? 0 : 2.0 * pairs.size() / total;
	}

	private static Set<String> pairs(String text) {
		String normalized = normalize(text);
		Set<String> pairs = new HashSet<>();
		for (int i = 0; i + 2 <= normalized.length(); i++) {
			pairs.add(normalized.substring(i, i + 2));
		}
		return pairs;
	}

	private static String normalize(String text) {
		return text.replaceAll("\\s", "").toLowerCase(Locale.ROOT);
	}

}
