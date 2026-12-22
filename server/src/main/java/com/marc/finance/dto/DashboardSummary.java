package com.marc.finance.dto;

import java.math.BigDecimal;
import java.util.List;

public record DashboardSummary(
        BigDecimal totalIncome,
        BigDecimal totalExpenses,
        BigDecimal netSavings,
        BigDecimal totalSavings,
        List<CategoryTotal> expenseByCategory,
        List<CategoryTotal> incomeByCategory,
        List<LabelTotal> labelTotals) {
}
