package com.marc.finance.repository;

import com.marc.finance.domain.Category;
import com.marc.finance.domain.CategoryType;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;

public interface CategoryRepository extends JpaRepository<Category, Long> {

    List<Category> findByOwnerIdOrderByNameAsc(Long ownerId);

    Optional<Category> findByIdAndOwnerId(Long id, Long ownerId);

    Optional<Category> findByOwnerIdAndTypeAndNameIgnoreCase(Long ownerId, CategoryType type, String name);

    void deleteByOwnerId(Long ownerId);
}
