package com.marc.finance.service;

import com.marc.finance.domain.User;
import com.marc.finance.repository.AccountRepository;
import com.marc.finance.repository.AuditLogRepository;
import com.marc.finance.repository.AuthTokenRepository;
import com.marc.finance.repository.CategoryRepository;
import com.marc.finance.repository.CurrencyRepository;
import com.marc.finance.repository.LabelRepository;
import com.marc.finance.repository.SavingsSnapshotRepository;
import com.marc.finance.repository.SavingsTargetRepository;
import com.marc.finance.repository.TransactionRepository;
import com.marc.finance.repository.UserRepository;
import java.time.Duration;
import java.time.Instant;
import lombok.RequiredArgsConstructor;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

/**
 * Permanently removes soft-deleted users once their grace period elapses. Owns the
 * FK-ordered deletion so the expired-login path can commit a purge in its own
 * transaction before the caller throws.
 */
@Service
@RequiredArgsConstructor
public class AccountPurger {

    public static final Duration GRACE_PERIOD = Duration.ofDays(30);

    private final UserRepository userRepository;
    private final CategoryRepository categoryRepository;
    private final CurrencyRepository currencyRepository;
    private final AuthTokenRepository authTokenRepository;
    private final AccountRepository accountRepository;
    private final TransactionRepository transactionRepository;
    private final LabelRepository labelRepository;
    private final SavingsTargetRepository savingsTargetRepository;
    private final AuditLogRepository auditLogRepository;
    private final SavingsSnapshotRepository savingsSnapshotRepository;

    /**
     * Deletes the user and every row they own. Runs in its own transaction so the
     * commit survives even when the caller rolls back afterwards (e.g. the 401 an
     * expired login still returns).
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void purge(Long userId) {
        User user = userRepository.findById(userId).orElse(null);
        if (user == null) {
            return;
        }
        transactionRepository.deleteByOwnerId(userId);
        accountRepository.deleteByOwnerId(userId);
        labelRepository.deleteByOwnerId(userId);
        categoryRepository.deleteByOwnerId(userId);
        currencyRepository.deleteByOwnerId(userId);
        savingsTargetRepository.deleteByOwnerId(userId);
        savingsSnapshotRepository.deleteByOwnerId(userId);
        auditLogRepository.deleteByOwnerId(userId);
        authTokenRepository.deleteByUserId(userId);
        userRepository.delete(user);
    }

    /** Hourly sweep that purges every user whose grace period has elapsed. */
    @Transactional
    @Scheduled(fixedRate = 3_600_000)
    public void purgeExpired() {
        userRepository.findByDeletedAtBefore(Instant.now().minus(GRACE_PERIOD))
                .forEach(user -> purge(user.getId()));
    }
}
