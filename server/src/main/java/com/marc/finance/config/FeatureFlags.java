package com.marc.finance.config;

import com.marc.finance.domain.FeatureFlag;
import com.marc.finance.repository.FeatureFlagRepository;
import com.marc.finance.service.NotFoundException;
import jakarta.annotation.PostConstruct;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/**
 * Runtime feature toggles, backed by the {@code feature_flag} table.
 *
 * A single source of truth so the enforcing service and the {@code /api/config}
 * endpoints the client reads can never disagree. Flags are seeded enabled on
 * startup, and an unknown flag reads as enabled, so a missing row leaves the
 * feature on.
 */
@Component
@RequiredArgsConstructor
public class FeatureFlags {

    public static final String ACCOUNT_DELETION = "account-deletion";
    public static final String SAVINGS_HISTORY_RESET = "savings-history-reset";
    public static final String ACCOUNT_SIGNUP = "account-signup";
    public static final String ACTIVITY_LOG = "activity-log";
    public static final String PASSWORD_CHANGE = "password-change";

    private final FeatureFlagRepository repository;

    /** Seed every flag enabled on startup so a fresh database has them present. */
    @PostConstruct
    void seedDefaults() {
        seedIfMissing(ACCOUNT_DELETION);
        seedIfMissing(SAVINGS_HISTORY_RESET);
        seedIfMissing(ACCOUNT_SIGNUP);
        seedIfMissing(ACTIVITY_LOG);
        seedIfMissing(PASSWORD_CHANGE);
    }

    private void seedIfMissing(String name) {
        if (repository.findByName(name).isEmpty()) {
            repository.save(new FeatureFlag(name, true));
        }
    }

    public boolean isAccountDeletionEnabled() {
        return isEnabled(ACCOUNT_DELETION);
    }

    public boolean isSavingsHistoryResetEnabled() {
        return isEnabled(SAVINGS_HISTORY_RESET);
    }

    public boolean isAccountSignupEnabled() {
        return isEnabled(ACCOUNT_SIGNUP);
    }

    public boolean isActivityLogEnabled() {
        return isEnabled(ACTIVITY_LOG);
    }

    public boolean isPasswordChangeEnabled() {
        return isEnabled(PASSWORD_CHANGE);
    }

    public List<FeatureFlag> list() {
        return repository.findAll();
    }

    @Transactional
    public FeatureFlag setEnabled(String name, boolean enabled) {
        FeatureFlag flag = repository.findByName(name)
                .orElseThrow(() -> new NotFoundException("Unknown feature flag: " + name));
        flag.setEnabled(enabled);
        return flag;
    }

    /** An unknown flag defaults to enabled, so a missing row leaves the feature on. */
    private boolean isEnabled(String name) {
        return repository.findByName(name).map(FeatureFlag::isEnabled).orElse(true);
    }
}
