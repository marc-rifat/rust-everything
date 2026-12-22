package com.marc.finance.dto;

import com.marc.finance.domain.AuditAction;
import com.marc.finance.domain.AuditLog;
import java.time.Instant;

public record AuditLogDto(
        Long id,
        Instant at,
        AuditAction action,
        String entityType,
        Long entityId,
        String details) {

    public static AuditLogDto from(AuditLog log) {
        return new AuditLogDto(log.getId(), log.getAt(), log.getAction(),
                log.getEntityType(), log.getEntityId(), log.getDetails());
    }
}
