package com.marc.finance.service;

import com.marc.finance.domain.AuditAction;
import com.marc.finance.domain.Currency;
import com.marc.finance.domain.User;
import com.marc.finance.dto.CurrencyDto;
import com.marc.finance.dto.CurrencyRequest;
import com.marc.finance.repository.AccountRepository;
import com.marc.finance.repository.CurrencyRepository;
import com.marc.finance.repository.UserRepository;
import java.util.List;
import java.util.Locale;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class CurrencyService {

    private final CurrencyRepository currencyRepository;
    private final AccountRepository accountRepository;
    private final UserRepository userRepository;
    private final AuditService auditService;

    @Transactional(readOnly = true)
    public List<CurrencyDto> list(Long userId) {
        return currencyRepository.findByOwnerIdOrderByCodeAsc(userId).stream()
                .map(CurrencyDto::from)
                .toList();
    }

    @Transactional
    public CurrencyDto create(Long userId, CurrencyRequest request) {
        String code = request.code().trim().toUpperCase(Locale.ROOT);
        if (currencyRepository.existsByOwnerIdAndCodeIgnoreCase(userId, code)) {
            throw new ConflictException("This currency is already in the list");
        }
        User owner = userRepository.getReferenceById(userId);
        Currency currency = currencyRepository.save(new Currency(owner, code));
        auditService.record(userId, AuditAction.CREATED, "CURRENCY", currency.getId(),
                code);
        return CurrencyDto.from(currency);
    }

    @Transactional
    public void delete(Long userId, Long id) {
        Currency currency = currencyRepository.findByIdAndOwnerId(id, userId)
                .orElseThrow(() -> new NotFoundException("Currency " + id + " not found"));
        if (accountRepository.existsByOwnerIdAndCurrencyIgnoreCase(userId, currency.getCode())) {
            throw new ConflictException("An account still uses this currency");
        }
        auditService.record(userId, AuditAction.DELETED, "CURRENCY", currency.getId(),
                currency.getCode());
        currencyRepository.delete(currency);
    }
}
