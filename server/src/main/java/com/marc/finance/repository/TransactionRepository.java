package com.marc.finance.repository;

import com.marc.finance.domain.CategoryType;
import com.marc.finance.domain.Transaction;
import com.marc.finance.dto.CategoryTotal;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface TransactionRepository extends JpaRepository<Transaction, Long> {

    List<Transaction> findByOwnerIdOrderByIdDesc(Long ownerId);

    Optional<Transaction> findByIdAndOwnerId(Long id, Long ownerId);

    boolean existsByAccountId(Long accountId);

    boolean existsByCategoryId(Long categoryId);

    @Query("""
            select sum(t.amount) from Transaction t
            where t.owner.id = :ownerId and t.type = :type
            """)
    BigDecimal sumAmount(@Param("ownerId") Long ownerId, @Param("type") CategoryType type);

    @Query("""
            select new com.marc.finance.dto.CategoryTotal(t.category.name, sum(t.amount))
            from Transaction t
            where t.owner.id = :ownerId and t.type = :type
            group by t.category.name
            order by sum(t.amount) desc
            """)
    List<CategoryTotal> totalsByCategory(@Param("ownerId") Long ownerId,
                                         @Param("type") CategoryType type);

    void deleteByOwnerId(Long ownerId);
}
