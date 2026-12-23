package dev.soebap.sync.application;

import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

import dev.soebap.common.api.ApiException;
import dev.soebap.common.sync.ErasureLock;
import dev.soebap.common.sync.RejectionCode;
import dev.soebap.common.sync.SyncHandler;
import dev.soebap.common.sync.SyncRecord;
import dev.soebap.common.sync.SyncRejectedException;
import dev.soebap.device.api.AuthenticatedDevice;
import dev.soebap.device.api.DeviceTokens;
import dev.soebap.sync.api.SyncStatus;

import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;

/**
 * 휴대폰이 보낸 변경분을 순서대로 처리한다.
 *
 * <p>트랜잭션은 여기서 열지 않는다. 기록마다 handler가 따로 열어야 하나가 실패해도 나머지가 저장된다. DB에 접속할 수
 * 없는 것처럼 기록의 문제가 아닌 오류는 잡지 않는다. 요청 전체가 실패하고 휴대폰이 나중에 다시 보낸다.
 */
@Service
public class ChangeUploadService {

	private final SyncHandlers handlers;

	private final SyncDataReader dataReader;

	private final SyncStatus status;

	private final DeviceTokens devices;

	private final ErasureLock lock;

	ChangeUploadService(SyncHandlers handlers, SyncDataReader dataReader, SyncStatus status,
			DeviceTokens devices, ErasureLock lock) {
		this.handlers = handlers;
		this.dataReader = dataReader;
		this.status = status;
		this.devices = devices;
		this.lock = lock;
	}

	public SyncResult upload(AuthenticatedDevice device, List<SyncChange> changes) {
		return lock.using(() -> {
			// 기다리는 사이에 기록을 모두 지웠거나 다른 휴대폰을 등록했으면 받지 않는다. 받으면 지운 기록이 되살아난다.
			if (!devices.isActive(device.deviceId())) {
				throw new ApiException(HttpStatus.UNAUTHORIZED, "UNAUTHORIZED", "연결이 끊긴 휴대폰입니다.");
			}
			return upload(device.userId(), changes);
		});
	}

	private SyncResult upload(UUID userId, List<SyncChange> changes) {
		List<SyncResult.Applied> applied = new ArrayList<>();
		List<SyncResult.Rejected> rejected = new ArrayList<>();
		for (SyncChange change : changes) {
			try {
				apply(userId, change);
				applied.add(new SyncResult.Applied(change.type(), change.id(), change.revision()));
			}
			catch (SyncRejectedException ex) {
				rejected.add(new SyncResult.Rejected(change.type(), change.id(), change.revision(), ex.code(),
						ex.getMessage()));
			}
		}
		status.markSynced(userId);
		return new SyncResult(applied, rejected);
	}

	private void apply(UUID userId, SyncChange change) {
		SyncHandler<?> handler = handlers.find(change.type())
			.orElseThrow(() -> new SyncRejectedException(RejectionCode.UNKNOWN_TYPE, "서버가 모르는 종류입니다"));
		apply(userId, change, handler);
	}

	private <D> void apply(UUID userId, SyncChange change, SyncHandler<D> handler) {
		if (change.revision() == null || change.revision() < 1) {
			throw invalid("revision: 1 이상이어야 합니다");
		}
		if (change.deleted() == null) {
			throw invalid("deleted: 값이 필요합니다");
		}
		SyncRecord<D> record = new SyncRecord<>(parseId(change.id()), change.revision(), change.deleted(),
				dataReader.read(change.data(), handler.dataType()));
		try {
			handler.apply(userId, record);
		}
		catch (DataIntegrityViolationException ex) {
			// 응답이 늦어 같은 기록이 동시에 두 번 오면 한쪽은 중복으로 실패한다. 다시 하면 이미 있는 것으로 처리된다.
			retry(userId, record, handler);
		}
	}

	private static <D> void retry(UUID userId, SyncRecord<D> record, SyncHandler<D> handler) {
		try {
			handler.apply(userId, record);
		}
		catch (DataIntegrityViolationException ex) {
			throw invalid("저장할 수 없는 값입니다");
		}
	}

	private static UUID parseId(String id) {
		try {
			UUID parsed = UUID.fromString(id);
			// fromString은 "1-1-1-1-1"도 받아들인다.
			if (parsed.toString().equals(id)) {
				return parsed;
			}
		}
		catch (IllegalArgumentException | NullPointerException ex) {
			// 아래에서 거절한다.
		}
		throw invalid("id: 소문자 UUID여야 합니다");
	}

	private static SyncRejectedException invalid(String message) {
		return new SyncRejectedException(RejectionCode.INVALID_DATA, message);
	}

}
