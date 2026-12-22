package com.marc.finance.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import static org.assertj.core.api.Assertions.assertThat;

import com.marc.finance.ApiTestSupport;
import com.marc.finance.domain.User;
import com.marc.finance.repository.AccountRepository;
import com.marc.finance.repository.CategoryRepository;
import com.marc.finance.repository.UserRepository;
import com.marc.finance.service.AccountPurger;
import java.time.Duration;
import java.time.Instant;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MvcResult;
import org.springframework.test.web.servlet.ResultActions;

/**
 * The 30-day soft-delete lifecycle: scheduling deletion keeps data but revokes sessions,
 * signing in within the window restores the account, and the grace period expiring purges
 * everything (on the next login, the next signup, or the scheduled sweep).
 */
class AccountSoftDeleteApiTest extends ApiTestSupport {

    @Autowired
    private UserRepository userRepository;

    @Autowired
    private AccountRepository accountRepository;

    @Autowired
    private CategoryRepository categoryRepository;

    @Autowired
    private AccountPurger accountPurger;

    @Test
    void softDeleteMarksDeletedRevokesSessionsAndKeepsData() throws Exception {
        String email = "soft-" + UUID.randomUUID() + "@test.dev";
        String token = signup(email);
        createAccount(token, "Checking", "CHECKING", "1500.00");
        long userId = userId(email);

        softDelete(token);

        // Marked for deletion...
        assertThat(userRepository.findByEmailIgnoreCase(email))
                .get().extracting(User::getDeletedAt).isNotNull();
        // ...every session revoked...
        apiGet("/api/auth/me", token).andExpect(status().isUnauthorized());
        // ...but the user's data rows are all still there.
        assertThat(accountRepository.findByOwnerIdOrderByNameAsc(userId)).hasSize(1);
        assertThat(categoryRepository.findByOwnerIdOrderByNameAsc(userId)).hasSize(11);
    }

    @Test
    void loginWithinGraceRestoresTheAccount() throws Exception {
        String email = "restore-" + UUID.randomUUID() + "@test.dev";
        String token = signup(email);
        softDelete(token);

        MvcResult result = login(email, "password123")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.restored").value(true))
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andReturn();

        // deletedAt is cleared and the fresh session works.
        assertThat(userRepository.findByEmailIgnoreCase(email))
                .get().extracting(User::getDeletedAt).isNull();
        String freshToken = json(result).get("token").asString();
        apiGet("/api/auth/me", freshToken).andExpect(status().isOk());
    }

    @Test
    void normalLoginIsNotFlaggedAsRestored() throws Exception {
        String email = "normal-" + UUID.randomUUID() + "@test.dev";
        signup(email);

        login(email, "password123")
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.restored").value(false));
    }

    @Test
    void signupDuringGraceIsBlockedWithPendingDeletionConflict() throws Exception {
        String email = "pending-" + UUID.randomUUID() + "@test.dev";
        String token = signup(email);
        softDelete(token);

        mvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"password123","displayName":"Again"}
                                """.formatted(email)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.detail")
                        .value("An account with this email is pending deletion — sign in to restore it."));
    }

    @Test
    void loginPastGracePurgesTheAccountAndDenies() throws Exception {
        String email = "expired-" + UUID.randomUUID() + "@test.dev";
        String token = signup(email);
        createAccount(token, "Checking", "CHECKING", "1500.00");
        long userId = userId(email);
        softDelete(token);
        expireDeletion(email);

        login(email, "password123").andExpect(status().isUnauthorized());

        // The user and every row they owned are gone.
        assertThat(userRepository.findByEmailIgnoreCase(email)).isEmpty();
        assertThat(accountRepository.findByOwnerIdOrderByNameAsc(userId)).isEmpty();
        assertThat(categoryRepository.findByOwnerIdOrderByNameAsc(userId)).isEmpty();
    }

    @Test
    void signupPastGracePurgesTheOldAccountAndCreatesAfresh() throws Exception {
        String email = "reclaim-" + UUID.randomUUID() + "@test.dev";
        String token = signup(email);
        createAccount(token, "Old", "CHECKING", "1500.00");
        long oldUserId = userId(email);
        softDelete(token);
        expireDeletion(email);

        String freshToken = signup(email);
        long newUserId = userId(email);

        assertThat(newUserId).isNotEqualTo(oldUserId);
        // The old account is gone; the fresh account starts with only its seeded categories.
        assertThat(accountRepository.findByOwnerIdOrderByNameAsc(oldUserId)).isEmpty();
        assertThat(accountRepository.findByOwnerIdOrderByNameAsc(newUserId)).isEmpty();
        apiGet("/api/categories", freshToken)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(11));
    }

    @Test
    void purgeExpiredRemovesOnlyUsersPastTheirGracePeriod() throws Exception {
        String activeEmail = "active-" + UUID.randomUUID() + "@test.dev";
        signup(activeEmail);

        String graceEmail = "grace-" + UUID.randomUUID() + "@test.dev";
        softDelete(signup(graceEmail));

        String expiredEmail = "sweep-" + UUID.randomUUID() + "@test.dev";
        softDelete(signup(expiredEmail));
        expireDeletion(expiredEmail);

        accountPurger.purgeExpired();

        // Active and still-within-grace users survive; only the expired one is removed.
        assertThat(userRepository.findByEmailIgnoreCase(activeEmail)).isPresent();
        assertThat(userRepository.findByEmailIgnoreCase(graceEmail)).isPresent();
        assertThat(userRepository.findByEmailIgnoreCase(expiredEmail)).isEmpty();
    }

    private void softDelete(String token) throws Exception {
        apiPost("/api/auth/delete-account", token, """
                {"password":"password123"}
                """).andExpect(status().isNoContent());
    }

    /** Backdates the soft-delete timestamp so the account reads as past its grace period. */
    private void expireDeletion(String email) {
        User user = userRepository.findByEmailIgnoreCase(email).orElseThrow();
        user.setDeletedAt(Instant.now().minus(Duration.ofDays(31)));
        userRepository.save(user);
    }

    private long userId(String email) {
        return userRepository.findByEmailIgnoreCase(email).orElseThrow().getId();
    }

    private ResultActions login(String email, String password) throws Exception {
        return mvc.perform(post("/api/auth/login")
                .contentType(MediaType.APPLICATION_JSON)
                .content("""
                        {"email":"%s","password":"%s"}
                        """.formatted(email, password)));
    }
}
