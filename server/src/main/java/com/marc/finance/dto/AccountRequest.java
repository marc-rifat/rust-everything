package com.marc.finance.dto;

import com.marc.finance.domain.AccountType;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;
import java.util.List;

public record AccountRequest(
        @NotBlank @Size(max = 100) String name,
        @NotNull AccountType type,
        @NotNull @Digits(integer = 17, fraction = 2,
                message = "must be at most 17 digits with up to 2 decimal places") BigDecimal balance,
        @NotBlank @Size(min = 3, max = 3) String currency,
        List<Long> labelIds) {
}
