package dev.soebap.sync.application;

import java.util.List;

import dev.soebap.common.sync.RejectionCode;
import jakarta.validation.constraints.NotNull;

public record SyncResult(@NotNull List<Applied> applied, @NotNull List<Rejected> rejected) {

	/** 저장했거나, 이미 있어서 무시한 기록 */
	public record Applied(@NotNull String type, @NotNull String id, @NotNull long revision) {
	}

	public record Rejected(@NotNull String type, @NotNull String id, @NotNull Long revision, @NotNull RejectionCode code,
			@NotNull String message) {
	}

}
