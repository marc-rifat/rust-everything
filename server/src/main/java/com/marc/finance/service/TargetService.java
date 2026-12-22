package com.marc.finance.service;

import com.marc.finance.domain.AuditAction;
import com.marc.finance.domain.SavingsTarget;
import com.marc.finance.domain.TargetType;
import com.marc.finance.domain.User;
import com.marc.finance.dto.TargetDto;
import com.marc.finance.dto.TargetRequest;
import com.marc.finance.repository.SavingsTargetRepository;
import com.marc.finance.repository.UserRepository;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class TargetService {

    private final SavingsTargetRepository savingsTargetRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public List<TargetDto> list(Long userId) {
        return savingsTargetRepository.findByOwnerIdOrderByIdAsc(userId).stream()
                .map(TargetDto::from)
                .toList();
    }

    @Transactional
    public TargetDto create(Long userId, TargetRequest request) {
        validate(request);
        User owner = userRepository.getReferenceById(userId);
        SavingsTarget target = new SavingsTarget(owner, request.name().trim(), request.type(),
                request.amount(), loanOnly(request, request.interestRate()),
                loanOnly(request, request.monthlyPayment()), request.savingsApy());
        savingsTargetRepository.save(target);
        auditService.record(userId, AuditAction.CREATED, "TARGET", target.getId(),
                summary(target));
        return TargetDto.from(target);
    }

    @Transactional
    public TargetDto update(Long userId, Long id, TargetRequest request) {
        validate(request);
        SavingsTarget target = getOwned(userId, id);
        AuditDetail detail = AuditDetail.changes()
                .rename(target.getName(), request.name().trim())
                .field("type", AuditDetail.lower(target.getType()), AuditDetail.lower(request.type()))
                .amount("amount", target.getAmount(), request.amount())
                .rate("rate", target.getInterestRate(), loanOnly(request, request.interestRate()))
                .amount("payment", target.getMonthlyPayment(), loanOnly(request, request.monthlyPayment()))
                .rate("APY", target.getSavingsApy(), request.savingsApy());
        target.setName(request.name().trim());
        target.setType(request.type());
        target.setAmount(request.amount());
        target.setInterestRate(loanOnly(request, request.interestRate()));
        target.setMonthlyPayment(loanOnly(request, request.monthlyPayment()));
        target.setSavingsApy(request.savingsApy());
        auditService.record(userId, AuditAction.UPDATED, "TARGET", target.getId(),
                detail.about(target.getName()));
        return TargetDto.from(target);
    }

    @Transactional
    public void delete(Long userId, Long id) {
        SavingsTarget target = getOwned(userId, id);
        auditService.record(userId, AuditAction.DELETED, "TARGET", target.getId(),
                summary(target));
        savingsTargetRepository.delete(target);
    }

    private static String summary(SavingsTarget target) {
        StringBuilder sb = new StringBuilder("'").append(target.getName()).append("' — ")
                .append(AuditDetail.lower(target.getType())).append(" ")
                .append(AuditDetail.money(target.getAmount()));
        if (target.getInterestRate() != null) {
            sb.append(" · ").append(AuditDetail.plain(target.getInterestRate())).append("%");
        }
        if (target.getMonthlyPayment() != null) {
            sb.append(" · ").append(AuditDetail.money(target.getMonthlyPayment())).append("/mo");
        }
        if (target.getSavingsApy() != null) {
            sb.append(" · APY ").append(AuditDetail.plain(target.getSavingsApy())).append("%");
        }
        return sb.toString();
    }

    private static void validate(TargetRequest request) {
        if (request.type() == TargetType.LOAN_PAYOFF
                && (request.interestRate() == null || request.monthlyPayment() == null)) {
            throw new BadRequestException(
                    "A loan payoff target needs an interest rate and a monthly payment");
        }
    }

    /** Loan fields are stored only for loan targets, whatever the client sends. */
    private static <T> T loanOnly(TargetRequest request, T value) {
        return request.type() == TargetType.LOAN_PAYOFF ? value : null;
    }

    private SavingsTarget getOwned(Long userId, Long id) {
        return savingsTargetRepository.findByIdAndOwnerId(id, userId)
                .orElseThrow(() -> new NotFoundException("Target " + id + " not found"));
    }
}
