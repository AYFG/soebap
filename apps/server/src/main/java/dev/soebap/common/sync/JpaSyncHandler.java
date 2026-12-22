package dev.soebap.common.sync;

import java.util.List;
import java.util.Optional;
import java.util.UUID;
import java.util.function.Function;
import java.util.function.Supplier;

import jakarta.persistence.EntityManager;

import org.springframework.data.domain.Limit;
import org.springframework.transaction.annotation.Isolation;
import org.springframework.transaction.annotation.Transactional;

/**
 * JPA로 저장하는 {@link SyncHandler}. 종류마다 다른 것은 엔티티와 상위 기록뿐이라 나머지를 여기에 모았다.
 *
 * <p>기록 하나가 트랜잭션 하나다. 그래서 하나가 실패해도 다른 기록은 남는다.
 */
public class JpaSyncHandler<E extends SyncedEntity<D>, D> implements SyncHandler<D> {

	/** 이 기록이 가리키는 상위 기록. 값이 비어 있으면 확인하지 않는다. */
	public record Parent<D>(String field, Function<D, UUID> id, SyncedRepository<?> repository) {
	}

	private final String type;

	private final Class<D> dataType;

	private final Supplier<E> newEntity;

	private final SyncedRepository<E> repository;

	private final EntityManager entityManager;

	private final List<Parent<D>> parents;

	@SafeVarargs
	public JpaSyncHandler(String type, Class<D> dataType, Supplier<E> newEntity, SyncedRepository<E> repository,
			EntityManager entityManager, Parent<D>... parents) {
		this.type = type;
		this.dataType = dataType;
		this.newEntity = newEntity;
		this.repository = repository;
		this.entityManager = entityManager;
		this.parents = List.of(parents);
	}

	@Override
	public String type() {
		return type;
	}

	@Override
	public Class<D> dataType() {
		return dataType;
	}

	/**
	 * READ_COMMITTED를 쓰는 이유: 잠금을 기다린 뒤에는 앞선 요청이 저장한 최신 값을 읽어야 revision을 바르게 비교한다.
	 */
	@Override
	@Transactional(isolation = Isolation.READ_COMMITTED)
	public void apply(UUID userId, SyncRecord<D> record) {
		Optional<E> existing = repository.findForUpdate(record.id());
		if (existing.isPresent() && !existing.get().accepts(userId, record)) {
			return;
		}
		checkParents(userId, record.data());
		if (existing.isPresent()) {
			existing.get().write(userId, record);
			return;
		}
		E entity = newEntity.get();
		entity.write(userId, record);
		// save()는 id가 이미 있으면 merge로 처리해 한 번 더 조회한다. 새 기록인 것을 알고 있으므로 바로 넣는다.
		entityManager.persist(entity);
	}

	@Override
	@Transactional(readOnly = true)
	public List<SyncRecord<D>> read(UUID userId, UUID afterId, int limit) {
		return repository.findPage(userId, afterId, Limit.of(limit)).stream().map(SyncedEntity::toRecord).toList();
	}

	private void checkParents(UUID userId, D data) {
		for (Parent<D> parent : parents) {
			UUID parentId = parent.id().apply(data);
			if (parentId != null && !parent.repository().existsByIdAndUserId(parentId, userId)) {
				throw new SyncRejectedException(RejectionCode.PARENT_NOT_FOUND, parent.field() + ": 상위 기록이 없습니다");
			}
		}
	}

}
