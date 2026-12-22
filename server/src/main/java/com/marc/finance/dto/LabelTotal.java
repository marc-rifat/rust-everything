package com.marc.finance.dto;

import java.math.BigDecimal;

public record LabelTotal(String label, String color, BigDecimal total, long accountCount) {
}
