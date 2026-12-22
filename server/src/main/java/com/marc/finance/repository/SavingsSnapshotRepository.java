package com.marc.finance.repository;

import com.marc.finance.domain.SavingsSnapshot;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface SavingsSnapshotRepository extends JpaRepository<SavingsSnapshot, Long> {

    List<SavingsSnapshot> findByOwnerIdOrderByAtAsc(Long ownerId);

    Optional<SavingsSnapshot> findTopByOwnerIdOrderByAtDesc(Long ownerId);

    long countByOwnerId(Long ownerId);

    void deleteByOwnerId(Long ownerId);
}
