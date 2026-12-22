package dev.soebap.sync.application;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import dev.soebap.common.sync.SyncHandler;
import dev.soebap.common.sync.SyncRecord;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.NotNull;

import org.springframework.stereotype.Service;

/** 전체 기록을 상위 데이터부터 나눠서 내보낸다. */
@Service
public class SnapshotService {

	public record Item(String type, UUID id, long revision, boolean deleted, Object data) {
	}

	@Schema(name = "SnapshotPage")
	public record Page(@NotNull List<Item> items,
			@Schema(types = { "string", "null" }, requiredMode = Schema.RequiredMode.REQUIRED) String nextCursor) {
	}

	private final SyncHandlers handlers;

	SnapshotService(SyncHandlers handlers) {
		this.handlers = handlers;
	}

	/** @param cursor 앞 쪽이 준 값. 처음이면 {@code null} */
	public Page read(UUID userId, String cursor, int limit) {
		SnapshotCursor start = (cursor != null) ? SnapshotCursor.decode(cursor)
				: new SnapshotCursor(handlers.all().getFirst().type(), SnapshotCursor.BEFORE_FIRST);
		List<SyncHandler<?>> remaining = handlers.from(start.type());
		if (remaining.isEmpty()) {
			throw SnapshotCursor.invalid();
		}

		// 하나를 더 읽어 다음 쪽이 있는지 확인한다.
		int wanted = limit + 1;
		List<Item> items = new ArrayList<>();
		UUID afterId = start.afterId();
		for (SyncHandler<?> handler : remaining) {
			for (SyncRecord<?> record : handler.read(userId, afterId, wanted - items.size())) {
				items.add(new Item(handler.type(), record.id(), record.revision(), record.deleted(), record.data()));
			}
			if (items.size() == wanted) {
				Item last = items.get(limit - 1);
				return new Page(List.copyOf(items.subList(0, limit)),
						new SnapshotCursor(last.type(), last.id()).encode());
			}
			afterId = SnapshotCursor.BEFORE_FIRST;
		}
		return new Page(items, null);
	}

}
