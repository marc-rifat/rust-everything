package com.marc.finance.dto;

import com.marc.finance.domain.Account;
import com.marc.finance.domain.AccountType;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.Comparator;
import java.util.List;

public record AccountDto(Long id, String name, AccountType type, BigDecimal balance, String currency,
                         List<LabelDto> labels, Instant updatedAt) {

    public static AccountDto from(Account account) {
        List<LabelDto> labels = account.getLabels().stream()
                .sorted(Comparator.comparing(l -> l.getName().toLowerCase()))
                .map(LabelDto::from)
                .toList();
        return new AccountDto(account.getId(), account.getName(), account.getType(),
                account.getBalance(), account.getCurrency(), labels, account.getUpdatedAt());
    }
}
