package com.marc.finance.repository;

import com.marc.finance.domain.Currency;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CurrencyRepository extends JpaRepository<Currency, Long> {

    List<Currency> findByOwnerIdOrderByCodeAsc(Long ownerId);

    Optional<Currency> findByIdAndOwnerId(Long id, Long ownerId);

    boolean existsByOwnerIdAndCodeIgnoreCase(Long ownerId, String code);

    void deleteByOwnerId(Long ownerId);
}
