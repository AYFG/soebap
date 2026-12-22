package dev.soebap.auth.infra;

import java.util.Optional;
import java.util.UUID;

import dev.soebap.auth.domain.Account;

import org.springframework.data.jpa.repository.JpaRepository;

public interface AccountRepository extends JpaRepository<Account, UUID> {

	Optional<Account> findByUsername(String username);

}
