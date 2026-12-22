package com.marc.finance.dto;

import com.marc.finance.domain.CategoryType;
import com.marc.finance.domain.Transaction;
import java.math.BigDecimal;
import java.time.Instant;

public record TransactionDto(
        Long id,
        Long accountId,
        String accountName,
        Long categoryId,
        String categoryName,
        CategoryType type,
        BigDecimal amount,
        String description,
        Instant updatedAt) {

    public static TransactionDto from(Transaction tx) {
        return new TransactionDto(
                tx.getId(),
                tx.getAccount().getId(),
                tx.getAccount().getName(),
                tx.getCategory().getId(),
                tx.getCategory().getName(),
                tx.getType(),
                tx.getAmount(),
                tx.getDescription(),
                tx.getUpdatedAt());
    }
}
