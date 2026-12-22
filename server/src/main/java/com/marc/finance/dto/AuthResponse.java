package com.marc.finance.dto;

public record AuthResponse(String token, UserDto user, boolean restored) {
}
