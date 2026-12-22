package com.marc.finance.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.marc.finance.ApiTestSupport;
import com.marc.finance.config.FeatureFlags;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;

/**
 * The runtime, DB-backed feature flags exposed under {@code /api/config}: the public
 * toggle surface itself, and the enforcement it drives on account deletion and the
 * savings-history reset.
 *
 * <p>Every test that disables a flag re-enables it in a {@code finally} block — the
 * whole suite shares one Spring context and one H2 database, so a leaked-off flag
 * would break any later test that relies on the default-on state.
 */
class FeatureFlagApiTest extends ApiTestSupport {

    @Test
    void flagsEndpointIsPublicAndListsEveryFlagEnabledByDefault() throws Exception {
        // No Authorization header — /api/config/** is excluded from the auth interceptor.
        mvc.perform(get("/api/config/flags"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[?(@.name=='account-deletion' && @.enabled==true)]").exists())
                .andExpect(jsonPath("$[?(@.name=='savings-history-reset' && @.enabled==true)]").exists())
                .andExpect(jsonPath("$[?(@.name=='account-signup' && @.enabled==true)]").exists())
                .andExpect(jsonPath("$[?(@.name=='activity-log' && @.enabled==true)]").exists())
                .andExpect(jsonPath("$[?(@.name=='password-change' && @.enabled==true)]").exists());
    }

    @Test
    void disablingPasswordChangeForbidsItAndKeepsTheOldPasswordWorking() throws Exception {
        String email = "flag-" + UUID.randomUUID() + "@test.dev";
        String token = signup(email);
        try {
            setFlag(FeatureFlags.PASSWORD_CHANGE, false);

            apiPost("/api/auth/change-password", token, """
                    {"currentPassword":"password123","newPassword":"newpassword456"}
                    """).andExpect(status().isForbidden());

            // Nothing changed — the original password still signs in.
            mvc.perform(post("/api/auth/login")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"email":"%s","password":"password123"}
                                    """.formatted(email)))
                    .andExpect(status().isOk());
        } finally {
            setFlag(FeatureFlags.PASSWORD_CHANGE, true);
        }
    }

    @Test
    void disablingAccountSignupForbidsNewRegistrationsButNotLogin() throws Exception {
        String email = "flag-" + UUID.randomUUID() + "@test.dev";
        String token = signup(email);
        try {
            setFlag(FeatureFlags.ACCOUNT_SIGNUP, false);

            mvc.perform(post("/api/auth/signup")
                            .contentType(MediaType.APPLICATION_JSON)
                            .content("""
                                    {"email":"blocked-%s@test.dev","password":"password123","displayName":"Blocked"}
                                    """.formatted(UUID.randomUUID())))
                    .andExpect(status().isForbidden());

            // Existing users are unaffected — only registration is gated.
            apiGet("/api/auth/me", token).andExpect(status().isOk());
        } finally {
            setFlag(FeatureFlags.ACCOUNT_SIGNUP, true);
        }
    }

    @Test
    void disablingActivityLogForbidsTheFeed() throws Exception {
        String token = signup();
        try {
            setFlag(FeatureFlags.ACTIVITY_LOG, false);

            apiGet("/api/activity", token).andExpect(status().isForbidden());
        } finally {
            setFlag(FeatureFlags.ACTIVITY_LOG, true);
        }

        apiGet("/api/activity", token).andExpect(status().isOk());
    }

    @Test
    void toggleRoundTripIsPublicAndReflectsInConfigAndFlagList() throws Exception {
        try {
            setFlag(FeatureFlags.ACCOUNT_DELETION, false);

            // A toggled flag shows up immediately in both the flag list and /api/config.
            mvc.perform(get("/api/config/flags"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$[?(@.name=='account-deletion' && @.enabled==false)]").exists());
            mvc.perform(get("/api/config"))
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.accountDeletion").value(false));
        } finally {
            setFlag(FeatureFlags.ACCOUNT_DELETION, true);
        }

        mvc.perform(get("/api/config"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.accountDeletion").value(true));
    }

    @Test
    void disablingAccountDeletionForbidsDeleteAndLeavesTheUserIntact() throws Exception {
        String token = signup("flag-" + UUID.randomUUID() + "@test.dev");
        try {
            setFlag(FeatureFlags.ACCOUNT_DELETION, false);

            // Correct password, but the feature is off — reject before touching anything.
            apiPost("/api/auth/delete-account", token, """
                    {"password":"password123"}
                    """).andExpect(status().isForbidden());

            // The account and its session are untouched.
            apiGet("/api/auth/me", token).andExpect(status().isOk());
        } finally {
            setFlag(FeatureFlags.ACCOUNT_DELETION, true);
        }
    }

    @Test
    void disablingSavingsHistoryResetForbidsResetAndLeavesHistoryIntact() throws Exception {
        String token = signup();
        createAccount(token, "Savings", "SAVINGS", "1500.00");
        try {
            setFlag(FeatureFlags.SAVINGS_HISTORY_RESET, false);

            apiPost("/api/dashboard/savings-history/reset", token, "{}")
                    .andExpect(status().isForbidden());

            // The signup + account snapshots are still there — nothing was cleared.
            apiGet("/api/dashboard/savings-history", token)
                    .andExpect(status().isOk())
                    .andExpect(jsonPath("$.length()").value(2));
        } finally {
            setFlag(FeatureFlags.SAVINGS_HISTORY_RESET, true);
        }
    }

    @Test
    void updatingUnknownFlagReturnsNotFound() throws Exception {
        mvc.perform(put("/api/config/flags/no-such-flag")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"enabled":false}
                                """))
                .andExpect(status().isNotFound());
    }

    @Test
    void updatingWithMissingEnabledReturnsBadRequest() throws Exception {
        mvc.perform(put("/api/config/flags/account-deletion")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isBadRequest());
    }

    /** Toggle a flag through the public API, asserting the echoed state. */
    private void setFlag(String name, boolean enabled) throws Exception {
        mvc.perform(put("/api/config/flags/" + name)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"enabled":%s}
                                """.formatted(enabled)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value(name))
                .andExpect(jsonPath("$.enabled").value(enabled));
    }
}
