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
import java.math.BigDecimal;
import lombok.AccessLevel;
import lombok.Getter;
import lombok.NoArgsConstructor;
import lombok.Setter;

/**
 * A financial goal. For SAVINGS, {@code amount} is the amount to save up to.
 * For LOAN_PAYOFF, {@code amount} is the current loan balance and
 * {@code interestRate} (annual %) plus {@code monthlyPayment} drive amortization.
 */
@Entity
@Getter
@Setter
@NoArgsConstructor(access = AccessLevel.PROTECTED)
public class SavingsTarget {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @Setter(AccessLevel.NONE)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "user_id")
    @Setter(AccessLevel.NONE)
    private User owner;

    @Column(nullable = false)
    private String name;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false)
    private TargetType type;

    @Column(nullable = false, precision = 19, scale = 2)
    private BigDecimal amount;

    /** Annual interest rate in percent; only for LOAN_PAYOFF. */
    @Column(precision = 7, scale = 4)
    private BigDecimal interestRate;

    /** Only for LOAN_PAYOFF. */
    @Column(precision = 19, scale = 2)
    private BigDecimal monthlyPayment;

    /** Optional annual yield (%) the savings pool earns while projecting. */
    @Column(precision = 7, scale = 4)
    private BigDecimal savingsApy;

    public SavingsTarget(User owner, String name, TargetType type, BigDecimal amount,
                         BigDecimal interestRate, BigDecimal monthlyPayment,
                         BigDecimal savingsApy) {
        this.owner = owner;
        this.name = name;
        this.type = type;
        this.amount = amount;
        this.interestRate = interestRate;
        this.monthlyPayment = monthlyPayment;
        this.savingsApy = savingsApy;
    }
}
