package com.marc.finance.web;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.marc.finance.ApiTestSupport;
import org.junit.jupiter.api.Test;

class DashboardApiTest extends ApiTestSupport {

    @Test
    void summarizesFixedEntriesAndBalances() throws Exception {
        String token = signup();
        long checking = createAccount(token, "Checking", "CHECKING", "1000.00");
        createAccount(token, "Savings", "SAVINGS", "2000.00");
        long salary = createCategory(token, "Pay", "INCOME");
        long rent = createCategory(token, "Housing", "EXPENSE");
        long food = createCategory(token, "Food", "EXPENSE");

        createTransaction(token, checking, salary, "3000.00", "salary");
        createTransaction(token, checking, rent, "1200.00", "rent");
        createTransaction(token, checking, food, "300.00", "groceries");
        createTransaction(token, checking, food, "100.00", "more food");

        apiGet("/api/dashboard", token)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalIncome").value(3000.00))
                .andExpect(jsonPath("$.totalExpenses").value(1600.00))
                .andExpect(jsonPath("$.netSavings").value(1400.00))
                // balances are snapshots — entries never move them: 1000 + 2000
                .andExpect(jsonPath("$.totalSavings").value(3000.00))
                .andExpect(jsonPath("$.expenseByCategory.length()").value(2))
                .andExpect(jsonPath("$.expenseByCategory[0].category").value("Housing"))
                .andExpect(jsonPath("$.expenseByCategory[0].total").value(1200.00))
                .andExpect(jsonPath("$.expenseByCategory[1].category").value("Food"))
                .andExpect(jsonPath("$.expenseByCategory[1].total").value(400.00))
                .andExpect(jsonPath("$.incomeByCategory.length()").value(1))
                .andExpect(jsonPath("$.incomeByCategory[0].category").value("Pay"));
    }

    @Test
    void newUserGetsZeros() throws Exception {
        String token = signup();
        apiGet("/api/dashboard", token)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalIncome").value(0))
                .andExpect(jsonPath("$.totalExpenses").value(0))
                .andExpect(jsonPath("$.netSavings").value(0))
                .andExpect(jsonPath("$.totalSavings").value(0))
                .andExpect(jsonPath("$.expenseByCategory.length()").value(0))
                .andExpect(jsonPath("$.incomeByCategory.length()").value(0));
    }

    @Test
    void dashboardIsScopedToUser() throws Exception {
        String tokenA = signup();
        String tokenB = signup();
        long accountA = createAccount(tokenA, "A", "CHECKING", "500.00");
        long salaryA = createCategory(tokenA, "PayA", "INCOME");
        createTransaction(tokenA, accountA, salaryA, "100.00", "a-only");

        apiGet("/api/dashboard", tokenB)
                .andExpect(jsonPath("$.totalIncome").value(0))
                .andExpect(jsonPath("$.totalSavings").value(0));
    }
}
