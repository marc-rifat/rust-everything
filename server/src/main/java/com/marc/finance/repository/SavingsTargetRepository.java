package com.marc.finance.repository;

import com.marc.finance.domain.SavingsTarget;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SavingsTargetRepository extends JpaRepository<SavingsTarget, Long> {

    List<SavingsTarget> findByOwnerIdOrderByIdAsc(Long ownerId);

    Optional<SavingsTarget> findByIdAndOwnerId(Long id, Long ownerId);

    void deleteByOwnerId(Long ownerId);
}
