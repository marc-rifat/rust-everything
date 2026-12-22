package com.marc.finance.repository;

import com.marc.finance.domain.Label;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface LabelRepository extends JpaRepository<Label, Long> {

    List<Label> findByOwnerIdOrderByNameAsc(Long ownerId);

    Optional<Label> findByIdAndOwnerId(Long id, Long ownerId);

    List<Label> findByOwnerIdAndIdIn(Long ownerId, Collection<Long> ids);

    void deleteByOwnerId(Long ownerId);
}
