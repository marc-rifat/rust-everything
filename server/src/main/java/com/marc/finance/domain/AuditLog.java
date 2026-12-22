package com.marc.finance.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * One immutable row per change the user makes — the app's backtracking trail.
 * Rows are only ever inserted, never updated or deleted by the application.
 */
@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class AuditLog {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id")
    private User owner;

    @Column(nullable = false)
    private Instant at;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private AuditAction action;

    /** What kind of thing changed: ACCOUNT, ENTRY, CATEGORY, LABEL, CURRENCY, TARGET. */
    @Column(nullable = false, length = 20)
    private String entityType;

    @Column(nullable = false)
    private Long entityId;

    /** Human-readable summary, including old → new values for updates. */
    @Column(nullable = false, length = 500)
    private String details;

    public AuditLog(User owner, AuditAction action, String entityType, Long entityId, String details) {
        this.owner = owner;
        this.at = Instant.now();
        this.action = action;
        this.entityType = entityType;
        this.entityId = entityId;
        this.details = details.length() > 500 ? details.substring(0, 500) : details;
    }
}
