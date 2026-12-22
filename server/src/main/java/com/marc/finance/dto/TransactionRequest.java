package com.marc.finance.dto;

import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

public record TransactionRequest(
        @NotNull Long accountId,
        @NotNull Long categoryId,
        @NotNull @Positive @Digits(integer = 17, fraction = 2,
                message = "must be at most 17 digits with up to 2 decimal places") BigDecimal amount,
        @Size(max = 255) String description) {
}
