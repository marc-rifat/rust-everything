package com.marc.finance.web;

import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.marc.finance.ApiTestSupport;
import org.junit.jupiter.api.Test;

class AccountApiTest extends ApiTestSupport {

    @Test
    void createAndListAccounts() throws Exception {
        String token = signup();
        createAccount(token, "Checking", "CHECKING", "1000.50");
        createAccount(token, "Savings", "SAVINGS", "5000.00");

        apiGet("/api/accounts", token)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].name").value("Checking"))
                .andExpect(jsonPath("$[0].balance").value(1000.50))
                .andExpect(jsonPath("$[1].name").value("Savings"));
    }

    @Test
    void updateAccount() throws Exception {
        String token = signup();
        long id = createAccount(token, "Old Name", "CASH", "50.00");

        apiPut("/api/accounts/" + id, token, """
                {"name":"New Name","type":"CHECKING","balance":75.25,"currency":"eur"}
                """)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("New Name"))
                .andExpect(jsonPath("$.type").value("CHECKING"))
                .andExpect(jsonPath("$.balance").value(75.25))
                .andExpect(jsonPath("$.currency").value("EUR"));
    }

    @Test
    void deleteAccountWithoutTransactions() throws Exception {
        String token = signup();
        long id = createAccount(token, "Temp", "CASH", "0.00");
        apiDelete("/api/accounts/" + id, token).andExpect(status().isNoContent());
        apiGet("/api/accounts", token).andExpect(jsonPath("$.length()").value(0));
    }

    @Test
    void deleteAccountWithTransactionsIsRejected() throws Exception {
        String token = signup();
        long accountId = createAccount(token, "Busy", "CHECKING", "100.00");
        long categoryId = createCategory(token, "Stuff", "EXPENSE");
        createTransaction(token, accountId, categoryId, "10.00", "test");

        apiDelete("/api/accounts/" + accountId, token).andExpect(status().isConflict());
    }

    @Test
    void validationErrorsReturn400() throws Exception {
        String token = signup();
        apiPost("/api/accounts", token, """
                {"name":"","type":null,"balance":null,"currency":"USDX"}
                """)
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.name").isNotEmpty())
                .andExpect(jsonPath("$.errors.type").isNotEmpty())
                .andExpect(jsonPath("$.errors.balance").isNotEmpty())
                .andExpect(jsonPath("$.errors.currency").isNotEmpty());
    }

    @Test
    void unknownAccountTypeIsRejected() throws Exception {
        String token = signup();
        apiPost("/api/accounts", token, """
                {"name":"X","type":"BITCOIN","balance":1,"currency":"USD"}
                """)
                .andExpect(status().isBadRequest());
    }

    @Test
    void usersCannotSeeOrModifyEachOthersAccounts() throws Exception {
        String tokenA = signup();
        String tokenB = signup();
        long accountA = createAccount(tokenA, "Private", "CHECKING", "999.00");

        apiGet("/api/accounts", tokenB).andExpect(jsonPath("$.length()").value(0));
        apiPut("/api/accounts/" + accountA, tokenB, """
                {"name":"Hacked","type":"CASH","balance":0,"currency":"USD"}
                """).andExpect(status().isNotFound());
        apiDelete("/api/accounts/" + accountA, tokenB).andExpect(status().isNotFound());
    }
}
