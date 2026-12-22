package com.marc.finance.repository;

import com.marc.finance.domain.AuthToken;
import org.springframework.data.jpa.repository.JpaRepository;

public interface AuthTokenRepository extends JpaRepository<AuthToken, String> {

    void deleteByUserId(Long userId);
}
