package com.marc.finance.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.marc.finance.ApiTestSupport;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;

class ActivityApiTest extends ApiTestSupport {

    @Test
    void recordsEveryMutationNewestFirst() throws Exception {
        String token = signup();
        long account = createAccount(token, "Checking", "CHECKING", "100.00");
        long category = createCategory(token, "Food", "EXPENSE");
        long tx = createTransaction(token, account, category, "50.00", "groceries");

        apiPut("/api/transactions/" + tx, token, """
                {"accountId":%d,"categoryId":%d,"amount":75.00,"description":"groceries"}
                """.formatted(account, category)).andExpect(status().isOk());
        apiDelete("/api/transactions/" + tx, token).andExpect(status().isNoContent());

        apiGet("/api/activity", token)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(5))
                .andExpect(jsonPath("$.totalItems").value(5))
                .andExpect(jsonPath("$.totalPages").value(1))
                .andExpect(jsonPath("$.items[0].action").value("DELETED"))
                .andExpect(jsonPath("$.items[0].entityType").value("ENTRY"))
                .andExpect(jsonPath("$.items[1].action").value("UPDATED"))
                .andExpect(jsonPath("$.items[1].details").value(
                        org.hamcrest.Matchers.containsString("50.00")))
                .andExpect(jsonPath("$.items[1].details").value(
                        org.hamcrest.Matchers.containsString("75.00")))
                .andExpect(jsonPath("$.items[2].action").value("CREATED"))
                .andExpect(jsonPath("$.items[4].entityType").value("ACCOUNT"))
                .andExpect(jsonPath("$.items[4].details").value(
                        org.hamcrest.Matchers.containsString("Checking")));
    }

    @Test
    void paginatesNewestFirst() throws Exception {
        String token = signup();
        long account = createAccount(token, "Checking", "CHECKING", "100.00");
        for (int i = 1; i <= 3; i++) {
            apiPut("/api/accounts/" + account, token, """
                    {"name":"Checking","type":"CHECKING","balance":%d,"currency":"USD","labelIds":[]}
                    """.formatted(100 + i)).andExpect(status().isOk());
        }
        // 4 rows total: 1 create + 3 updates
        apiGet("/api/activity?page=0&size=3", token)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(3))
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.totalPages").value(2))
                .andExpect(jsonPath("$.totalItems").value(4))
                .andExpect(jsonPath("$.items[0].details").value(
                        org.hamcrest.Matchers.containsString("103")));

        apiGet("/api/activity?page=1&size=3", token)
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].action").value("CREATED"));
    }

    @Test
    void recordsAccountBalanceChanges() throws Exception {
        String token = signup();
        long account = createAccount(token, "Robin", "SAVINGS", "1000.00");
        apiPut("/api/accounts/" + account, token, """
                {"name":"Robin","type":"SAVINGS","balance":1500.00,"currency":"USD","labelIds":[]}
                """).andExpect(status().isOk());

        apiGet("/api/activity", token)
                .andExpect(jsonPath("$.items[0].action").value("UPDATED"))
                .andExpect(jsonPath("$.items[0].details").value(
                        org.hamcrest.Matchers.containsString("1000.00")))
                .andExpect(jsonPath("$.items[0].details").value(
                        org.hamcrest.Matchers.containsString("1500.00")));
    }

    @Test
    void recordsLoginAndLogout() throws Exception {
        String email = "session-" + UUID.randomUUID() + "@test.dev";
        String signupToken = signup(email);

        // A fresh signup issues a session but is not itself a recorded event.
        apiGet("/api/activity", signupToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(0));

        // Explicit sign-in records a LOGIN entry.
        MvcResult login = mvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"password123"}
                                """.formatted(email)))
                .andExpect(status().isOk())
                .andReturn();
        String loginToken = json(login).get("token").asString();

        apiGet("/api/activity", loginToken)
                .andExpect(jsonPath("$.items.length()").value(1))
                .andExpect(jsonPath("$.items[0].action").value("LOGIN"))
                .andExpect(jsonPath("$.items[0].entityType").value("SESSION"))
                .andExpect(jsonPath("$.items[0].details").value("Signed in"));

        // Signing out records a LOGOUT entry against the same user.
        mvc.perform(post("/api/auth/logout")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + loginToken))
                .andExpect(status().isNoContent());

        // Read back through the still-valid signup token (activity is user-scoped).
        apiGet("/api/activity", signupToken)
                .andExpect(jsonPath("$.items.length()").value(2))
                .andExpect(jsonPath("$.items[0].action").value("LOGOUT"))
                .andExpect(jsonPath("$.items[0].entityType").value("SESSION"))
                .andExpect(jsonPath("$.items[0].details").value("Signed out"))
                .andExpect(jsonPath("$.items[1].action").value("LOGIN"));
    }

    @Test
    void activityIsScopedToUser() throws Exception {
        String tokenA = signup();
        String tokenB = signup();
        createAccount(tokenA, "A", "CHECKING", "0.00");

        apiGet("/api/activity", tokenB)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(0))
                .andExpect(jsonPath("$.totalItems").value(0));
    }
}
