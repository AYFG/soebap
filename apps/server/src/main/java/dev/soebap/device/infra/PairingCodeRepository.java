package dev.soebap.device.infra;

import java.util.Optional;
import java.util.UUID;

import dev.soebap.device.domain.PairingCode;
import jakarta.persistence.LockModeType;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;

public interface PairingCodeRepository extends JpaRepository<PairingCode, UUID> {

	/** 두 휴대폰이 같은 코드를 동시에 보내도 하나만 통과하도록 잠그고 읽는다. */
	@Lock(LockModeType.PESSIMISTIC_WRITE)
	Optional<PairingCode> findByCodeHash(String codeHash);

}
