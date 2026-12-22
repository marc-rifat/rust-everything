package com.marc.finance.dto;

import com.marc.finance.domain.SavingsTarget;
import com.marc.finance.domain.TargetType;
import java.math.BigDecimal;

public record TargetDto(
        Long id,
        String name,
        TargetType type,
        BigDecimal amount,
        BigDecimal interestRate,
        BigDecimal monthlyPayment,
        BigDecimal savingsApy) {

    public static TargetDto from(SavingsTarget target) {
        return new TargetDto(target.getId(), target.getName(), target.getType(),
                target.getAmount(), target.getInterestRate(), target.getMonthlyPayment(),
                target.getSavingsApy());
    }
}
