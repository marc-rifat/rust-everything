package com.marc.finance.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.marc.finance.ApiTestSupport;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

/** Password change, account deletion, and the savings-history chart data. */
class UserAccountApiTest extends ApiTestSupport {

    @Test
    void changesPasswordAndOldOneStopsWorking() throws Exception {
        String email = "pw-" + UUID.randomUUID() + "@test.dev";
        String token = signup(email);

        apiPost("/api/auth/change-password", token, """
                {"currentPassword":"wrong-pass","newPassword":"newpass123"}
                """).andExpect(status().isBadRequest());

        apiPost("/api/auth/change-password", token, """
                {"currentPassword":"password123","newPassword":"newpass123"}
                """).andExpect(status().isNoContent());

        login(email, "password123").andExpect(status().isUnauthorized());
        login(email, "newpass123").andExpect(status().isOk());
        // existing session stays valid
        apiGet("/api/auth/me", token).andExpect(status().isOk());
    }

    @Test
    void deleteAccountRequiresCorrectPasswordAndSoftDeletesTheAccount() throws Exception {
        String email = "del-" + UUID.randomUUID() + "@test.dev";
        String token = signup(email);
        String otherToken = signup();
        createAccount(token, "Checking", "CHECKING", "1500.00");
        createAccount(otherToken, "Untouched", "SAVINGS", "900.00");

        apiPost("/api/auth/delete-account", token, """
                {"password":"nope-nope"}
                """).andExpect(status().isBadRequest());

        apiPost("/api/auth/delete-account", token, """
                {"password":"password123"}
                """).andExpect(status().isNoContent());

        // The session is revoked immediately...
        apiGet("/api/auth/me", token).andExpect(status().isUnauthorized());
        // ...but signing back in within the grace period restores the account.
        login(email, "password123")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.restored").value(true));
        // Another user's data is never touched.
        apiGet("/api/accounts", otherToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1));
    }

    @Test
    void configEndpointIsPublicAndReportsFeatureFlagsEnabled() throws Exception {
        // No Authorization header — /api/config is excluded from the auth interceptor.
        mvc.perform(get("/api/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accountDeletion").value(true))
                .andExpect(jsonPath("$.savingsHistoryReset").value(true))
                .andExpect(jsonPath("$.accountSignup").value(true))
                .andExpect(jsonPath("$.activityLog").value(true))
                .andExpect(jsonPath("$.passwordChange").value(true));
    }

    @Test
    void savingsHistoryKeepsTheSignupBaselineAndOnePointPerDay() throws Exception {
        String token = signup();
        long id = createAccount(token, "Savings", "SAVINGS", "1500.00");

        // First account write appends a second point after the signup baseline.
        apiGet("/api/dashboard/savings-history", token)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].total").value(0.00))
                .andExpect(jsonPath("$[1].total").value(1500.00));

        // Further same-day writes refresh that day's point instead of appending.
        apiPut("/api/accounts/" + id, token, """
                {"name":"Savings","type":"SAVINGS","balance":2000.00,"currency":"USD"}
                """).andExpect(status().isOk());
        apiDelete("/api/accounts/" + id, token).andExpect(status().isNoContent());

        apiGet("/api/dashboard/savings-history", token)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(2))
                .andExpect(jsonPath("$[0].total").value(0.00))
                .andExpect(jsonPath("$[1].total").value(0.00));
    }

    @Test
    void savingsHistoryIsScopedToTheUser() throws Exception {
        String token = signup();
        String otherToken = signup();
        createAccount(otherToken, "Other", "CHECKING", "5000.00");

        apiGet("/api/dashboard/savings-history", token)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(1))
                .andExpect(jsonPath("$[0].total").value(0.00));
    }

    private org.springframework.test.web.servlet.ResultActions login(String email, String password)
            throws Exception {
        return mvc.perform(post("/api/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"email":"%s","password":"%s"}
                        """.formatted(email, password)));
    }
}
