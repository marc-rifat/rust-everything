package com.marc.finance.service;

import com.marc.finance.domain.AuditAction;
import com.marc.finance.domain.Label;
import com.marc.finance.domain.User;
import com.marc.finance.dto.LabelDto;
import com.marc.finance.dto.LabelRequest;
import com.marc.finance.repository.AccountRepository;
import com.marc.finance.repository.LabelRepository;
import com.marc.finance.repository.UserRepository;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class LabelService {

    private final LabelRepository labelRepository;
    private final AccountRepository accountRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public List<LabelDto> list(Long userId) {
        return labelRepository.findByOwnerIdOrderByNameAsc(userId).stream()
                .map(LabelDto::from)
                .toList();
    }

    @Transactional
    public LabelDto create(Long userId, LabelRequest request) {
        User owner = userRepository.getReferenceById(userId);
        Label label = labelRepository.save(
                new Label(owner, request.name().trim(), request.color().toLowerCase()));
        auditService.record(userId, AuditAction.CREATED, "LABEL", label.getId(),
                "'" + label.getName() + "' — " + label.getColor());
        return LabelDto.from(label);
    }

    @Transactional
    public LabelDto update(Long userId, Long id, LabelRequest request) {
        Label label = getOwned(userId, id);
        AuditDetail detail = AuditDetail.changes()
                .rename(label.getName(), request.name().trim())
                .field("color", label.getColor(), request.color().toLowerCase());
        label.setName(request.name().trim());
        label.setColor(request.color().toLowerCase());
        auditService.record(userId, AuditAction.UPDATED, "LABEL", label.getId(),
                detail.about(label.getName()));
        return LabelDto.from(label);
    }

    /** Deletes the label and silently unassigns it from any accounts that carry it. */
    @Transactional
    public void delete(Long userId, Long id) {
        Label label = getOwned(userId, id);
        accountRepository.findByOwnerIdOrderByNameAsc(userId)
                .forEach(account -> account.getLabels().remove(label));
        auditService.record(userId, AuditAction.DELETED, "LABEL", label.getId(),
                "'" + label.getName() + "'");
        labelRepository.delete(label);
    }

    private Label getOwned(Long userId, Long id) {
        return labelRepository.findByIdAndOwnerId(id, userId)
                .orElseThrow(() -> new NotFoundException("Label " + id + " not found"));
    }
}
