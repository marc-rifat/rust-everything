package com.marc.finance.repository;

import com.marc.finance.domain.Account;
import com.marc.finance.dto.LabelTotal;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AccountRepository extends JpaRepository<Account, Long> {

    List<Account> findByOwnerIdOrderByNameAsc(Long ownerId);

    Optional<Account> findByIdAndOwnerId(Long id, Long ownerId);

    boolean existsByOwnerIdAndCurrencyIgnoreCase(Long ownerId, String currency);

    @Query("select sum(a.balance) from Account a where a.owner.id = :ownerId")
    BigDecimal sumBalances(@Param("ownerId") Long ownerId);

    @Query("""
            select new com.marc.finance.dto.LabelTotal(l.name, l.color, sum(a.balance), count(a))
            from Account a join a.labels l
            where a.owner.id = :ownerId
            group by l.id, l.name, l.color
            order by sum(a.balance) desc
            """)
    List<LabelTotal> totalsByLabel(@Param("ownerId") Long ownerId);

    void deleteByOwnerId(Long ownerId);
}
