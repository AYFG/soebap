package dev.soebap.common.sync;

import java.util.UUID;

import jakarta.persistence.Id;
import jakarta.persistence.MappedSuperclass;

/**
 * 휴대폰에서 받은 모든 기록의 공통 컬럼과 revision 판단.
 *
 * @param <D> 휴대폰과 주고받는 값의 모양
 */
@MappedSuperclass
public abstract class SyncedEntity<D> {

	@Id
	private UUID id;

	private UUID userId;

	private long revision;

	private boolean deleted;

	/**
	 * 이미 있는 기록에 휴대폰이 보낸 내용을 덮어써도 되는지 판단한다. 시각이 아니라 revision만 본다.
	 * @return 보낸 것이 더 최신이면 {@code true}, 같거나 오래됐으면 {@code false}
	 */
	public final boolean accepts(UUID userId, SyncRecord<D> record) {
		if (!this.userId.equals(userId)) {
			throw new SyncRejectedException(RejectionCode.ID_CONFLICT, "이미 쓰고 있는 id입니다");
		}
		return record.revision() > this.revision;
	}

	/** 공통 컬럼과 종류별 컬럼을 모두 새 값으로 바꾼다. */
	public final void write(UUID userId, SyncRecord<D> record) {
		this.id = record.id();
		this.userId = userId;
		this.revision = record.revision();
		this.deleted = record.deleted();
		overwrite(record.data());
	}

	public final SyncRecord<D> toRecord() {
		return new SyncRecord<>(id, revision, deleted, toData());
	}

	/** 종류별 컬럼을 모두 새 값으로 바꾼다. */
	protected abstract void overwrite(D data);

	protected abstract D toData();

}
