package com.marc.finance.dto;

/**
 * Public client-facing feature configuration. The client reads this at startup
 * to decide which flagged features to surface (e.g. whether to show the
 * "Delete account" or "Reset savings history" controls).
 */
public record AppConfigResponse(
        boolean accountDeletion,
        boolean savingsHistoryReset,
        boolean accountSignup,
        boolean activityLog,
        boolean passwordChange) {
}
