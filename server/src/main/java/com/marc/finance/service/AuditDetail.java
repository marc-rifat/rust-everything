package com.marc.finance.service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.Objects;

/**
 * Builds terse audit detail strings for updates: only the fields that actually
 * changed, e.g. {@code 'Water Bill': amount 51.14 → 60.00; category Utilities → Insurance}.
 */
final class AuditDetail {

    private final List<String> changes = new ArrayList<>();

    private AuditDetail() {
    }

    static AuditDetail changes() {
        return new AuditDetail();
    }

    static String lower(Enum<?> value) {
        return value.name().toLowerCase().replace('_', ' ');
    }

    /** Rates print without trailing zeros, so 20.0000 and 20 both read as {@code 20}. */
    static String plain(BigDecimal value) {
        return value.stripTrailingZeros().toPlainString();
    }

    /** Money always prints with two decimals, whatever scale the source had. */
    static String money(BigDecimal value) {
        return value.setScale(2, RoundingMode.HALF_UP).toPlainString();
    }

    AuditDetail rename(String before, String after) {
        if (!Objects.equals(before, after)) {
            changes.add("renamed '" + before + "' → '" + after + "'");
        }
        return this;
    }

    AuditDetail field(String name, Object before, Object after) {
        if (!Objects.equals(before, after)) {
            changes.add(name + " " + orDash(before) + " → " + orDash(after));
        }
        return this;
    }

    /** BigDecimal compares by value, so 3.05 vs 3.0500 is not a change. */
    AuditDetail amount(String name, BigDecimal before, BigDecimal after) {
        boolean changed = before == null || after == null
                ? !Objects.equals(before, after)
                : before.compareTo(after) != 0;
        if (changed) {
            changes.add(name + " " + (before == null ? "—" : money(before))
                    + " → " + (after == null ? "—" : money(after)));
        }
        return this;
    }

    /** Like {@link #amount} but prints both sides via {@link #plain}. */
    AuditDetail rate(String name, BigDecimal before, BigDecimal after) {
        boolean changed = before == null || after == null
                ? !Objects.equals(before, after)
                : before.compareTo(after) != 0;
        if (changed) {
            changes.add(name + " " + (before == null ? "—" : plain(before))
                    + " → " + (after == null ? "—" : plain(after)));
        }
        return this;
    }

    /** e.g. {@code 'Water Bill': amount 51.14 → 60.00}; renames stand on their own. */
    String about(String subject) {
        if (changes.isEmpty()) {
            return "'" + subject + "': no changes";
        }
        String joined = String.join("; ", changes);
        return joined.startsWith("renamed") ? joined : "'" + subject + "': " + joined;
    }

    private static String orDash(Object value) {
        return value == null ? "—" : value.toString();
    }
}
