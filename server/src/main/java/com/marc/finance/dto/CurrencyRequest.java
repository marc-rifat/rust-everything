package com.marc.finance.dto;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;

public record CurrencyRequest(
        @NotBlank @Pattern(regexp = "^[A-Za-z]{3}$", message = "must be a 3-letter code like USD")
        String code) {
}
