package com.marc.finance.service;

import com.marc.finance.domain.AuditAction;
import com.marc.finance.domain.AuditLog;
import com.marc.finance.dto.ActivityPageDto;
import com.marc.finance.dto.AuditLogDto;
import com.marc.finance.repository.AuditLogRepository;
import com.marc.finance.repository.UserRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Append-only change trail. {@link #record} joins the caller's transaction, so a
 * mutation and its audit row commit (or roll back) together.
 */
@Service
@RequiredArgsConstructor
public class AuditService {

    private final AuditLogRepository auditLogRepository;
    private final UserRepository userRepository;

    @Transactional
    public void record(Long userId, AuditAction action, String entityType, Long entityId, String details) {
        auditLogRepository.save(new AuditLog(
                userRepository.getReferenceById(userId), action, entityType, entityId, details));
    }

    @Transactional(readOnly = true)
    public ActivityPageDto list(Long userId, int page, int size) {
        Page<AuditLog> result = auditLogRepository.findByOwnerIdOrderByIdDesc(
                userId, PageRequest.of(page, size));
        return new ActivityPageDto(
                result.getContent().stream().map(AuditLogDto::from).toList(),
                result.getNumber(), result.getTotalPages(), result.getTotalElements());
    }
}
