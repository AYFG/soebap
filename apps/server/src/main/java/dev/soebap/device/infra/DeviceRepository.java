package dev.soebap.device.infra;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

import dev.soebap.device.domain.Device;

import org.springframework.data.jpa.repository.JpaRepository;

public interface DeviceRepository extends JpaRepository<Device, UUID> {

	Optional<Device> findByTokenHashAndRevokedAtIsNull(String tokenHash);

	boolean existsByIdAndRevokedAtIsNull(UUID id);

	List<Device> findByUserIdAndRevokedAtIsNull(UUID userId);

}
