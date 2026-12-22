package dev.soebap.common.sync;

import java.util.List;
import java.util.UUID;

/**
 * 기록 종류 하나의 저장과 조회. 업무 모듈이 구현하고 sync 모듈이 호출한다.
 *
 * <p>상위 데이터가 먼저 오도록 빈에 {@code @Order}를 붙인다. 전체 복원이 이 순서로 내보낸다.
 */
public interface SyncHandler<D> {

	/** 테이블 이름과 같은 종류 이름. 예: {@code workout_set} */
	String type();

	Class<D> dataType();

	/**
	 * 휴대폰이 보낸 revision이 더 크면 저장하고, 아니면 무시한다.
	 * @throws SyncRejectedException 이 기록만 거절할 때
	 */
	void apply(UUID userId, SyncRecord<D> record);

	/** {@code afterId}보다 뒤의 기록을 id 순으로 돌려준다. 지운 기록도 포함한다. */
	List<SyncRecord<D>> read(UUID userId, UUID afterId, int limit);

}
