package dev.soebap.common.sync;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import jakarta.persistence.LockModeType;

import org.springframework.data.domain.Limit;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.NoRepositoryBean;

@NoRepositoryBean
public interface SyncedRepository<E extends SyncedEntity<?>> extends JpaRepository<E, UUID> {

	/** 읽고 나서 저장할 때까지 다른 요청이 같은 행을 바꾸지 못하게 잠근다. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	@Query("select e from #{#entityName} e where e.id = :id")
	Optional<E> findForUpdate(UUID id);

	@Query("select e from #{#entityName} e where e.userId = :userId and e.id > :afterId order by e.id")
	List<E> findPage(UUID userId, UUID afterId, Limit limit);

	boolean existsByIdAndUserId(UUID id, UUID userId);

}
