package com.marc.finance.web;

import com.marc.finance.dto.AuthResponse;
import com.marc.finance.dto.ChangePasswordRequest;
import com.marc.finance.dto.DeleteAccountRequest;
import com.marc.finance.dto.LoginRequest;
import com.marc.finance.dto.SignupRequest;
import com.marc.finance.dto.UserDto;
import com.marc.finance.service.AuthService;
import io.swagger.v3.oas.annotations.Operation;
import io.swagger.v3.oas.annotations.Parameter;
import io.swagger.v3.oas.annotations.responses.ApiResponse;
import io.swagger.v3.oas.annotations.responses.ApiResponses;
import io.swagger.v3.oas.annotations.security.SecurityRequirements;
import io.swagger.v3.oas.annotations.tags.Tag;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestAttribute;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/auth")
@RequiredArgsConstructor
@Tag(name = "Authentication", description = "Account registration, sign-in, session, and credential management")
public class AuthController {

    private final AuthService authService;

    @PostMapping("/signup")
    @ResponseStatus(HttpStatus.CREATED)
    @SecurityRequirements
    @Operation(summary = "Register a new account",
            description = "Creates a user, seeds default categories and currency, and returns an auth token.")
    @ApiResponses({
            @ApiResponse(responseCode = "201", description = "Account created; token and user returned"),
            @ApiResponse(responseCode = "400", description = "Validation failed"),
            @ApiResponse(responseCode = "403", description = "Account sign-up is disabled by feature flag"),
            @ApiResponse(responseCode = "409",
                    description = "An account with this email already exists, or is pending deletion during its grace period")
    })
    public AuthResponse signup(@Valid @RequestBody SignupRequest request) {
        return authService.signup(request);
    }

    @PostMapping("/login")
    @SecurityRequirements
    @Operation(summary = "Sign in",
            description = "Validates credentials and returns an auth token for the session. Signing in during the "
                    + "30-day grace period restores a soft-deleted account; the response's restored flag marks that.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Signed in; token and user returned"),
            @ApiResponse(responseCode = "400", description = "Validation failed"),
            @ApiResponse(responseCode = "401", description = "Invalid email or password")
    })
    public AuthResponse login(@Valid @RequestBody LoginRequest request) {
        return authService.login(request);
    }

    @PostMapping("/logout")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @SecurityRequirements
    @Operation(summary = "Sign out",
            description = "Revokes the session token supplied in the Authorization header, if present.")
    @ApiResponses({
            @ApiResponse(responseCode = "204", description = "Session revoked")
    })
    public void logout(@RequestHeader(value = HttpHeaders.AUTHORIZATION, required = false) String authorization) {
        authService.logout(AuthInterceptor.extractToken(authorization));
    }

    @GetMapping("/me")
    @Operation(summary = "Get the current user",
            description = "Returns the profile of the authenticated user.")
    @ApiResponses({
            @ApiResponse(responseCode = "200", description = "Current user returned"),
            @ApiResponse(responseCode = "401", description = "Missing, invalid, or expired token")
    })
    public UserDto me(@Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId) {
        return authService.currentUser(userId);
    }

    @PostMapping("/change-password")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Change password",
            description = "Updates the password after re-confirming the current one.")
    @ApiResponses({
            @ApiResponse(responseCode = "204", description = "Password changed"),
            @ApiResponse(responseCode = "400", description = "Validation failed or current password is incorrect"),
            @ApiResponse(responseCode = "401", description = "Missing, invalid, or expired token"),
            @ApiResponse(responseCode = "403", description = "Password change is disabled by feature flag")
    })
    public void changePassword(@Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId,
                               @Valid @RequestBody ChangePasswordRequest request) {
        authService.changePassword(userId, request);
    }

    @PostMapping("/delete-account")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    @Operation(summary = "Delete account",
            description = "Schedules the account for deletion with a 30-day grace period after re-confirming the "
                    + "password; sessions are revoked immediately and signing in within the window restores it.")
    @ApiResponses({
            @ApiResponse(responseCode = "204", description = "Account scheduled for deletion"),
            @ApiResponse(responseCode = "400", description = "Validation failed or password is incorrect"),
            @ApiResponse(responseCode = "401", description = "Missing, invalid, or expired token"),
            @ApiResponse(responseCode = "403", description = "Account deletion is disabled by feature flag")
    })
    public void deleteAccount(@Parameter(hidden = true) @RequestAttribute(AuthInterceptor.USER_ID_ATTRIBUTE) Long userId,
                              @Valid @RequestBody DeleteAccountRequest request) {
        authService.deleteAccount(userId, request);
    }
}
