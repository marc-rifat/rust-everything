package com.marc.finance.dto;

import java.util.List;

/** One page of the audit log, newest first. */
public record ActivityPageDto(
        List<AuditLogDto> items,
        int page,
        int totalPages,
        long totalItems) {
}
