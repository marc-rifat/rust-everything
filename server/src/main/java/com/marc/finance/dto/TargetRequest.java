package com.marc.finance.dto;

import com.marc.finance.domain.TargetType;
import jakarta.validation.constraints.Digits;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Positive;
import jakarta.validation.constraints.PositiveOrZero;
import jakarta.validation.constraints.Size;
import java.math.BigDecimal;

/** For LOAN_PAYOFF, {@code interestRate} and {@code monthlyPayment} are required (service-checked). */
public record TargetRequest(
        @NotBlank @Size(max = 100) String name,
        @NotNull TargetType type,
        @NotNull @Positive @Digits(integer = 17, fraction = 2,
                message = "must be at most 17 digits with up to 2 decimal places") BigDecimal amount,
        @PositiveOrZero @Digits(integer = 3, fraction = 4,
                message = "must be at most 3 digits with up to 4 decimal places") BigDecimal interestRate,
        @Positive @Digits(integer = 17, fraction = 2,
                message = "must be at most 17 digits with up to 2 decimal places") BigDecimal monthlyPayment,
        @PositiveOrZero @Digits(integer = 3, fraction = 4,
                message = "must be at most 3 digits with up to 4 decimal places") BigDecimal savingsApy) {
}
