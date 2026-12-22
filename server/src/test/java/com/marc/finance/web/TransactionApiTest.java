package com.marc.finance.web;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.marc.finance.ApiTestSupport;
import java.time.Instant;
import org.junit.jupiter.api.Test;
import org.springframework.test.web.servlet.MvcResult;

class TransactionApiTest extends ApiTestSupport {

    @Test
    void updatedAtIsSetOnCreateAndRefreshedOnUpdate() throws Exception {
        String token = signup();
        long account = createAccount(token, "Main", "CHECKING", "100.00");
        long category = createCategory(token, "Pay", "INCOME");
        long id = createTransaction(token, account, category, "50.00", "first");

        MvcResult created = apiGet("/api/transactions", token).andReturn();
        Instant createdStamp = Instant.parse(json(created).get(0).get("updatedAt").asString());

        Thread.sleep(10);
        apiPut("/api/transactions/" + id, token, """
                {"accountId":%d,"categoryId":%d,"amount":75.00,"description":"edited"}
                """.formatted(account, category)).andExpect(status().isOk());

        MvcResult updated = apiGet("/api/transactions", token).andReturn();
        Instant updatedStamp = Instant.parse(json(updated).get(0).get("updatedAt").asString());
        assertThat(updatedStamp).isAfter(createdStamp);
    }

    @Test
    void entriesNeverTouchAccountBalances() throws Exception {
        String token = signup();
        long accountId = createAccount(token, "Main", "CHECKING", "100.00");
        long salary = createCategory(token, "Pay", "INCOME");
        long food = createCategory(token, "Food", "EXPENSE");

        long txId = createTransaction(token, accountId, salary, "250.00", "payday");
        createTransaction(token, accountId, food, "30.00", "lunch");
        apiPut("/api/transactions/" + txId, token, """
                {"accountId":%d,"categoryId":%d,"amount":999.00,"description":"edited"}
                """.formatted(accountId, salary)).andExpect(status().isOk());
        apiDelete("/api/transactions/" + txId, token).andExpect(status().isNoContent());

        // fixed entries are declarations, not events: the snapshot balance is untouched
        apiGet("/api/accounts", token)
                .andExpect(jsonPath("$[0].balance").value(100.00));
    }

    @Test
    void transactionTypeIsDerivedFromCategory() throws Exception {
        String token = signup();
        long accountId = createAccount(token, "Main", "CHECKING", "0.00");
        long income = createCategory(token, "Gift", "INCOME");

        apiPost("/api/transactions", token, """
                {"accountId":%d,"categoryId":%d,"amount":10,"description":"bday"}
                """.formatted(accountId, income))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.type").value("INCOME"))
                .andExpect(jsonPath("$.accountName").value("Main"))
                .andExpect(jsonPath("$.categoryName").value("Gift"));
    }

    @Test
    void updateMovesAnEntryBetweenAccountsAndRetypesByCategory() throws Exception {
        String token = signup();
        long first = createAccount(token, "First", "CHECKING", "100.00");
        long second = createAccount(token, "Second", "SAVINGS", "100.00");
        long food = createCategory(token, "Food", "EXPENSE");
        long salary = createCategory(token, "Pay", "INCOME");
        long txId = createTransaction(token, first, food, "40.00", "dinner");

        apiPut("/api/transactions/" + txId, token, """
                {"accountId":%d,"categoryId":%d,"amount":25.00,"description":"corrected"}
                """.formatted(second, salary))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.amount").value(25.00))
                .andExpect(jsonPath("$.accountName").value("Second"))
                .andExpect(jsonPath("$.type").value("INCOME"));
    }

    @Test
    void listsAllEntries() throws Exception {
        String token = signup();
        long accountId = createAccount(token, "Main", "CHECKING", "0.00");
        long food = createCategory(token, "Food", "EXPENSE");
        createTransaction(token, accountId, food, "10.00", "groceries");
        createTransaction(token, accountId, food, "20.00", "daycare");

        apiGet("/api/transactions", token)
                .andExpect(jsonPath("$.length()").value(2));
    }

    @Test
    void unknownAccountOrCategoryReturns404() throws Exception {
        String token = signup();
        long accountId = createAccount(token, "Main", "CHECKING", "0.00");
        long food = createCategory(token, "Food", "EXPENSE");

        apiPost("/api/transactions", token, """
                {"accountId":999999,"categoryId":%d,"amount":5,"description":""}
                """.formatted(food)).andExpect(status().isNotFound());
        apiPost("/api/transactions", token, """
                {"accountId":%d,"categoryId":999999,"amount":5,"description":""}
                """.formatted(accountId)).andExpect(status().isNotFound());
    }

    @Test
    void negativeOrZeroAmountIsRejected() throws Exception {
        String token = signup();
        long accountId = createAccount(token, "Main", "CHECKING", "0.00");
        long food = createCategory(token, "Food", "EXPENSE");

        apiPost("/api/transactions", token, """
                {"accountId":%d,"categoryId":%d,"amount":-5,"description":""}
                """.formatted(accountId, food))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.amount").isNotEmpty());
        apiPost("/api/transactions", token, """
                {"accountId":%d,"categoryId":%d,"amount":0,"description":""}
                """.formatted(accountId, food))
                .andExpect(status().isBadRequest());
    }

    @Test
    void outOfBoundsAmountsGetAFriendlyMessage() throws Exception {
        String token = signup();
        long accountId = createAccount(token, "Main", "CHECKING", "0.00");
        long food = createCategory(token, "Food", "EXPENSE");

        apiPost("/api/transactions", token, """
                {"accountId":%d,"categoryId":%d,"amount":100.999,"description":""}
                """.formatted(accountId, food))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.amount")
                        .value("must be at most 17 digits with up to 2 decimal places"));
        apiPost("/api/transactions", token, """
                {"accountId":%d,"categoryId":%d,"amount":999999999999999999,"description":""}
                """.formatted(accountId, food))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.amount")
                        .value("must be at most 17 digits with up to 2 decimal places"));
    }

    @Test
    void usersCannotUseEachOthersAccountsOrTransactions() throws Exception {
        String tokenA = signup();
        String tokenB = signup();
        long accountA = createAccount(tokenA, "A", "CHECKING", "0.00");
        long categoryA = createCategory(tokenA, "ACat", "EXPENSE");
        long txA = createTransaction(tokenA, accountA, categoryA, "5.00", "private");

        // B cannot create entries against A's account/category
        long accountB = createAccount(tokenB, "B", "CHECKING", "0.00");
        apiPost("/api/transactions", tokenB, """
                {"accountId":%d,"categoryId":%d,"amount":5,"description":""}
                """.formatted(accountA, categoryA))
                .andExpect(status().isNotFound());

        // B cannot see, update, or delete A's entry
        apiGet("/api/transactions", tokenB).andExpect(jsonPath("$.length()").value(0));
        apiPut("/api/transactions/" + txA, tokenB, """
                {"accountId":%d,"categoryId":%d,"amount":1,"description":""}
                """.formatted(accountB, categoryA))
                .andExpect(status().isNotFound());
        apiDelete("/api/transactions/" + txA, tokenB).andExpect(status().isNotFound());
    }
}
