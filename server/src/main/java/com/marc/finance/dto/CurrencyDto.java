package com.marc.finance.dto;

import com.marc.finance.domain.Currency;

public record CurrencyDto(Long id, String code) {

    public static CurrencyDto from(Currency currency) {
        return new CurrencyDto(currency.getId(), currency.getCode());
    }
}
