package com.marc.finance.dto;

import com.marc.finance.domain.SavingsSnapshot;
import java.math.BigDecimal;
import java.time.Instant;

public record SavingsPointDto(Instant at, BigDecimal total) {

    public static SavingsPointDto from(SavingsSnapshot snapshot) {
        return new SavingsPointDto(snapshot.getAt(), snapshot.getTotal());
    }
}
