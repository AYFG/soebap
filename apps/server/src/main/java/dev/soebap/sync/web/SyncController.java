package dev.soebap.sync.web;

import java.util.List;

import dev.soebap.common.api.CurrentUser;
import dev.soebap.device.api.AuthenticatedDevice;
import dev.soebap.sync.application.ChangeUploadService;
import dev.soebap.sync.application.SnapshotService;
import dev.soebap.sync.application.SyncChange;
import dev.soebap.sync.application.SyncResult;
import io.swagger.v3.oas.annotations.Operation;
import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/sync")
class SyncController {

	static final int MAX_ITEMS = 500;

	record UploadRequest(@NotNull @Size(max = MAX_ITEMS) List<@NotNull SyncChange> changes) {
	}

	private final ChangeUploadService uploads;

	private final SnapshotService snapshots;

	SyncController(ChangeUploadService uploads, SnapshotService snapshots) {
		this.uploads = uploads;
		this.snapshots = snapshots;
	}

	@Operation(operationId = "uploadChanges", summary = "바뀐 기록을 올린다. 일부가 거절돼도 200이다")
	@PostMapping("/changes")
	SyncResult upload(@AuthenticationPrincipal AuthenticatedDevice device, @Valid @RequestBody UploadRequest request) {
		return uploads.upload(device, request.changes());
	}

	@Operation(operationId = "readSnapshot", summary = "전체 기록을 나눠서 받는다")
	@GetMapping("/snapshot")
	SnapshotService.Page snapshot(@AuthenticationPrincipal CurrentUser user,
			@RequestParam(required = false) String cursor,
			@RequestParam(defaultValue = "" + MAX_ITEMS) @Min(1) @Max(MAX_ITEMS) int limit) {
		return snapshots.read(user.userId(), cursor, limit);
	}

}
