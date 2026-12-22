package dev.soebap.sync.application;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.SequencedCollection;

import dev.soebap.common.sync.SyncHandler;

import org.springframework.stereotype.Component;

/** 업무 모듈이 등록한 {@link SyncHandler}를 {@code @Order} 순서대로 모아 둔다. */
@Component
public class SyncHandlers {

	private final LinkedHashMap<String, SyncHandler<?>> byType = new LinkedHashMap<>();

	SyncHandlers(List<SyncHandler<?>> handlers) {
		for (SyncHandler<?> handler : handlers) {
			SyncHandler<?> duplicate = byType.put(handler.type(), handler);
			if (duplicate != null) {
				throw new IllegalStateException("같은 종류를 맡은 SyncHandler가 둘입니다: " + handler.type());
			}
		}
	}

	Optional<SyncHandler<?>> find(String type) {
		return Optional.ofNullable(byType.get(type));
	}

	public SequencedCollection<SyncHandler<?>> all() {
		return byType.sequencedValues();
	}

	/** {@code type}부터 끝까지 */
	List<SyncHandler<?>> from(String type) {
		return byType.sequencedEntrySet()
			.stream()
			.dropWhile(entry -> !entry.getKey().equals(type))
			.map(Map.Entry::getValue)
			.<SyncHandler<?>>map(handler -> handler)
			.toList();
	}

}
