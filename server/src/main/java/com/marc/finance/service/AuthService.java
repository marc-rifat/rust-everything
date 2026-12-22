package com.marc.finance.service;

import com.marc.finance.config.FeatureFlags;
import com.marc.finance.domain.AuditAction;
import com.marc.finance.domain.AuthToken;
import com.marc.finance.domain.Category;
import com.marc.finance.domain.CategoryType;
import com.marc.finance.domain.Currency;
import com.marc.finance.domain.SavingsSnapshot;
import com.marc.finance.domain.User;
import com.marc.finance.dto.AuthResponse;
import com.marc.finance.dto.ChangePasswordRequest;
import com.marc.finance.dto.DeleteAccountRequest;
import com.marc.finance.dto.LoginRequest;
import com.marc.finance.dto.SignupRequest;
import com.marc.finance.dto.UserDto;
import com.marc.finance.repository.AuthTokenRepository;
import com.marc.finance.repository.CategoryRepository;
import com.marc.finance.repository.CurrencyRepository;
import com.marc.finance.repository.SavingsSnapshotRepository;
import com.marc.finance.repository.UserRepository;
import java.math.BigDecimal;
import java.security.SecureRandom;
import java.time.Instant;
import java.util.Base64;
import java.util.List;
import java.util.Optional;
import lombok.RequiredArgsConstructor;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class AuthService {

    private static final List<String> DEFAULT_INCOME_CATEGORIES =
            List.of("Salary", "Freelance", "Investments");
    private static final List<String> DEFAULT_EXPENSE_CATEGORIES =
            List.of("Rent", "Groceries", "Dining Out", "Transport", "Utilities",
                    "Entertainment", "Health", "Subscriptions");

    private final UserRepository userRepository;
    private final CategoryRepository categoryRepository;
    private final CurrencyRepository currencyRepository;
    private final AuthTokenRepository authTokenRepository;
    private final SavingsSnapshotRepository savingsSnapshotRepository;
    private final AccountPurger accountPurger;
    private final AuditService auditService;
    private final PasswordEncoder passwordEncoder;
    private final FeatureFlags featureFlags;

    private final SecureRandom random = new SecureRandom();

    @Transactional
    public AuthResponse signup(SignupRequest request) {
        if (!featureFlags.isAccountSignupEnabled()) {
            throw new ForbiddenException("Account sign-up is currently disabled.");
        }
        String email = request.email().trim().toLowerCase();
        User existing = userRepository.findByEmailIgnoreCase(email).orElse(null);
        if (existing != null) {
            if (existing.getDeletedAt() == null) {
                throw new ConflictException("An account with this email already exists");
            }
            if (Instant.now().isBefore(existing.getDeletedAt().plus(AccountPurger.GRACE_PERIOD))) {
                throw new ConflictException(
                        "An account with this email is pending deletion — sign in to restore it.");
            }
            accountPurger.purge(existing.getId());
        }
        User user = userRepository.save(
                new User(email, request.displayName().trim(), passwordEncoder.encode(request.password())));
        seedDefaultCategories(user);
        currencyRepository.save(new Currency(user, "USD"));
        savingsSnapshotRepository.save(new SavingsSnapshot(user, BigDecimal.ZERO));
        return new AuthResponse(issueToken(user.getId()), UserDto.from(user), false);
    }

    @Transactional
    public AuthResponse login(LoginRequest request) {
        User user = userRepository.findByEmailIgnoreCase(request.email().trim())
                .orElseThrow(() -> new UnauthorizedException("Invalid email or password"));
        // Past the grace period the account is due for removal; purge it (in its own
        // transaction, so it survives this rollback) and deny the sign-in.
        if (user.getDeletedAt() != null
                && Instant.now().isAfter(user.getDeletedAt().plus(AccountPurger.GRACE_PERIOD))) {
            accountPurger.purge(user.getId());
            throw new UnauthorizedException("Invalid email or password");
        }
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new UnauthorizedException("Invalid email or password");
        }
        boolean restored = false;
        if (user.getDeletedAt() != null) {
            user.setDeletedAt(null);
            auditService.record(user.getId(), AuditAction.UPDATED, "USER", user.getId(), "Account restored");
            restored = true;
        }
        auditService.record(user.getId(), AuditAction.LOGIN, "SESSION", user.getId(), "Signed in");
        return new AuthResponse(issueToken(user.getId()), UserDto.from(user), restored);
    }

    @Transactional
    public void logout(String token) {
        if (token == null) {
            return;
        }
        // Resolve the owner before deleting the token so the sign-out is attributed.
        authTokenRepository.findById(token).ifPresent(session -> {
            auditService.record(session.getUserId(), AuditAction.LOGOUT, "SESSION",
                    session.getUserId(), "Signed out");
            authTokenRepository.delete(session);
        });
    }

    @Transactional(readOnly = true)
    public Optional<Long> resolveUserId(String token) {
        return Optional.ofNullable(token)
                .flatMap(authTokenRepository::findById)
                .map(AuthToken::getUserId);
    }

    @Transactional(readOnly = true)
    public UserDto currentUser(Long userId) {
        return userRepository.findById(userId)
                .map(UserDto::from)
                .orElseThrow(() -> new UnauthorizedException("Unknown user"));
    }

    @Transactional
    public void changePassword(Long userId, ChangePasswordRequest request) {
        if (!featureFlags.isPasswordChangeEnabled()) {
            throw new ForbiddenException("Password change is currently disabled.");
        }
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new UnauthorizedException("Unknown user"));
        if (!passwordEncoder.matches(request.currentPassword(), user.getPasswordHash())) {
            throw new BadRequestException("Current password is incorrect");
        }
        user.changePassword(passwordEncoder.encode(request.newPassword()));
        auditService.record(userId, AuditAction.UPDATED, "USER", userId, "Changed password");
    }

    /**
     * Schedules the account for deletion: marks it soft-deleted and revokes every
     * session. Data rows are kept until the grace period elapses; the password
     * re-confirms intent.
     */
    @Transactional
    public void deleteAccount(Long userId, DeleteAccountRequest request) {
        if (!featureFlags.isAccountDeletionEnabled()) {
            throw new ForbiddenException("Account deletion is currently disabled.");
        }
        User user = userRepository.findById(userId)
                .orElseThrow(() -> new UnauthorizedException("Unknown user"));
        if (!passwordEncoder.matches(request.password(), user.getPasswordHash())) {
            throw new BadRequestException("Password is incorrect");
        }
        auditService.record(userId, AuditAction.UPDATED, "USER", userId, "Scheduled account for deletion");
        user.setDeletedAt(Instant.now());
        authTokenRepository.deleteByUserId(userId);
    }

    private String issueToken(Long userId) {
        byte[] bytes = new byte[32];
        random.nextBytes(bytes);
        String token = Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
        authTokenRepository.save(new AuthToken(token, userId));
        return token;
    }

    private void seedDefaultCategories(User user) {
        DEFAULT_INCOME_CATEGORIES.forEach(name ->
                categoryRepository.save(new Category(user, name, CategoryType.INCOME)));
        DEFAULT_EXPENSE_CATEGORIES.forEach(name ->
                categoryRepository.save(new Category(user, name, CategoryType.EXPENSE)));
    }
}
