package com.marc.finance.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import java.math.BigDecimal;
import java.time.Instant;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;

/**
 * Total savings (sum of all account balances) at a point in time. A baseline
 * row is written at signup; account create/update/delete keeps at most one
 * additional row per UTC day (same-day writes refresh that day's row), so the
 * dashboard charts end-of-day totals instead of every intermediate edit.
 */
@Entity
@Getter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class SavingsSnapshot {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id")
    private User owner;

    @Column(nullable = false)
    private Instant at;

    @Column(nullable = false, precision = 19, scale = 2)
    private BigDecimal total;

    public SavingsSnapshot(User owner, BigDecimal total) {
        this.owner = owner;
        this.total = total;
        this.at = Instant.now();
    }

    /** Same-day re-snapshot: moves this row to now with the fresh total. */
    public void refresh(BigDecimal total) {
        this.total = total;
        this.at = Instant.now();
    }
}
