package com.marc.finance.web;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import static org.assertj.core.api.Assertions.assertThat;

import com.marc.finance.ApiTestSupport;
import com.marc.finance.repository.AuthTokenRepository;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;

class AuthApiTest extends ApiTestSupport {

    @Autowired
    private AuthTokenRepository authTokenRepository;

    @Test
    void signupReturnsTokenAndUser() throws Exception {
        String email = "signup-" + UUID.randomUUID() + "@test.dev";
        mvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"password123","displayName":"Marc"}
                                """.formatted(email)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.token").isNotEmpty())
                .andExpect(jsonPath("$.user.email").value(email))
                .andExpect(jsonPath("$.user.displayName").value("Marc"));
    }

    @Test
    void signupSeedsDefaultCategories() throws Exception {
        String token = signup();
        apiGet("/api/categories", token)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.length()").value(11));
    }

    @Test
    void signupRejectsDuplicateEmail() throws Exception {
        String email = "dup-" + UUID.randomUUID() + "@test.dev";
        signup(email);
        mvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"password123","displayName":"Other"}
                                """.formatted(email)))
                .andExpect(status().isConflict());
    }

    @Test
    void signupValidatesInput() throws Exception {
        mvc.perform(post("/api/auth/signup")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"not-an-email","password":"short","displayName":""}
                                """))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors.email").isNotEmpty())
                .andExpect(jsonPath("$.errors.password").isNotEmpty())
                .andExpect(jsonPath("$.errors.displayName").isNotEmpty());
    }

    @Test
    void loginSucceedsWithCorrectCredentials() throws Exception {
        String email = "login-" + UUID.randomUUID() + "@test.dev";
        signup(email);
        mvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"password123"}
                                """.formatted(email)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.token").isNotEmpty());
    }

    @Test
    void loginRejectsWrongPassword() throws Exception {
        String email = "wrongpw-" + UUID.randomUUID() + "@test.dev";
        signup(email);
        mvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"%s","password":"wrong-password"}
                                """.formatted(email)))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void loginRejectsUnknownUser() throws Exception {
        mvc.perform(post("/api/auth/login")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"email":"nobody@test.dev","password":"password123"}
                                """))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void meReturnsCurrentUser() throws Exception {
        String email = "me-" + UUID.randomUUID() + "@test.dev";
        String token = signup(email);
        apiGet("/api/auth/me", token)
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(email));
    }

    @Test
    void protectedEndpointsRequireToken() throws Exception {
        mvc.perform(get("/api/accounts")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/dashboard")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/accounts")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer bogus-token"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void sessionsArePersistedInTheDatabaseUntilLogout() throws Exception {
        long before = authTokenRepository.count();
        String token = signup();
        assertThat(authTokenRepository.count()).isEqualTo(before + 1);
        assertThat(authTokenRepository.findById(token)).isPresent();

        // The same token keeps working across repeated requests — no expiry.
        for (int i = 0; i < 3; i++) {
            apiGet("/api/auth/me", token).andExpect(status().isOk());
        }

        mvc.perform(post("/api/auth/logout")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isNoContent());
        assertThat(authTokenRepository.findById(token)).isEmpty();
    }

    @Test
    void logoutInvalidatesToken() throws Exception {
        String token = signup();
        apiGet("/api/accounts", token).andExpect(status().isOk());
        mvc.perform(post("/api/auth/logout")
                        .header(HttpHeaders.AUTHORIZATION, "Bearer " + token))
                .andExpect(status().isNoContent());
        apiGet("/api/accounts", token).andExpect(status().isUnauthorized());
    }
}
