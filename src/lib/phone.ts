export type PhoneAuditCategory =
  | 'VALID_10_DIGIT'
  | 'AUTO_CORRECTED_11_ENDING_9'
  | 'INVALID_BELOW_10'
  | 'INVALID_ABOVE_11'
  | 'AMBIGUOUS_11_NOT_ENDING_9'
  | 'MISSING';

export interface PhoneAuditResult {
  original: string;
  digits: string;
  normalized: string;
  category: PhoneAuditCategory;
  needsManualReview: boolean;
  wasAutoCorrected: boolean;
  reason: string;
}

/**
 * Strict validation for newly entered or edited Indian mobile numbers.
 * Does NOT silently truncate or modify the user's input.
 */
export function validateIndianMobile(raw?: string | null): {
  valid: boolean;
  trimmed: string;
  error?: string;
} {
  const trimmed = (raw ?? '').toString().trim();
  if (!trimmed) {
    return { valid: false, trimmed, error: 'Phone number is required.' };
  }
  if (!/^\d+$/.test(trimmed)) {
    return {
      valid: false,
      trimmed,
      error: 'Phone number must contain only digits (10 digits required).',
    };
  }
  if (trimmed.length !== 10) {
    return {
      valid: false,
      trimmed,
      error: `Phone number must be exactly 10 digits (entered ${trimmed.length}).`,
    };
  }
  return { valid: true, trimmed };
}

/**
 * Legacy & Excel import phone number audit and normalization.
 * - Exactly 10 digits -> keep unchanged
 * - Exactly 11 digits ending in 9 -> remove final 9
 * - Otherwise -> flag for manual review/correction
 */
export function auditAndNormalizeLegacyPhone(raw?: string | null): PhoneAuditResult {
  const original = (raw ?? '').toString().trim();
  const digits = original.replace(/\D/g, '');

  if (!original || !digits) {
    return {
      original,
      digits: '',
      normalized: '',
      category: 'MISSING',
      needsManualReview: true,
      wasAutoCorrected: false,
      reason: 'Missing phone number',
    };
  }

  if (digits.length === 10) {
    return {
      original,
      digits,
      normalized: digits,
      category: 'VALID_10_DIGIT',
      needsManualReview: false,
      wasAutoCorrected: false,
      reason: 'Valid 10-digit number',
    };
  }

  if (digits.length === 11 && digits.endsWith('9')) {
    return {
      original,
      digits,
      normalized: digits.slice(0, 10),
      category: 'AUTO_CORRECTED_11_ENDING_9',
      needsManualReview: false,
      wasAutoCorrected: true,
      reason: '11-digit legacy number ending in 9 normalized to 10 digits',
    };
  }

  if (digits.length === 11) {
    return {
      original,
      digits,
      normalized: digits,
      category: 'AMBIGUOUS_11_NOT_ENDING_9',
      needsManualReview: true,
      wasAutoCorrected: false,
      reason: '11-digit number not ending in 9 requires manual verification',
    };
  }

  if (digits.length < 10) {
    return {
      original,
      digits,
      normalized: digits,
      category: 'INVALID_BELOW_10',
      needsManualReview: true,
      wasAutoCorrected: false,
      reason: `Number has ${digits.length} digits (< 10) and requires manual correction`,
    };
  }

  return {
    original,
    digits,
    normalized: digits,
    category: 'INVALID_ABOVE_11',
    needsManualReview: true,
    wasAutoCorrected: false,
    reason: `Number has ${digits.length} digits (> 11) and requires manual correction`,
  };
}

export interface ExcelPhoneRowInput {
  rowNumber: number;
  customerName: string;
  phone?: string | null;
}

export interface ExcelPhoneBatchSummary {
  totalRows: number;
  validCount: number;
  autoCorrectedCount: number;
  flaggedCount: number;
  duplicateCount: number;
  flaggedRows: Array<{
    rowNumber: number;
    customerName: string;
    originalPhone: string;
    category: PhoneAuditCategory;
    reason: string;
  }>;
  correctedRows: Array<{
    rowNumber: number;
    customerName: string;
    originalPhone: string;
    normalizedPhone: string;
  }>;
  duplicates: Array<{
    phone: string;
    rows: Array<{ rowNumber: number; customerName: string; originalPhone: string }>;
  }>;
}

/**
 * Validates and summarizes customer mobile numbers from an Excel import batch
 * without silently discarding invalid rows.
 */
export function auditExcelPhoneBatch(rows: ExcelPhoneRowInput[]): ExcelPhoneBatchSummary {
  const flaggedRows: ExcelPhoneBatchSummary['flaggedRows'] = [];
  const correctedRows: ExcelPhoneBatchSummary['correctedRows'] = [];
  const byNormalized = new Map<
    string,
    Array<{ rowNumber: number; customerName: string; originalPhone: string }>
  >();

  let validCount = 0;

  for (const row of rows) {
    const res = auditAndNormalizeLegacyPhone(row.phone);
    if (res.category === 'VALID_10_DIGIT') {
      validCount++;
    } else if (res.category === 'AUTO_CORRECTED_11_ENDING_9') {
      correctedRows.push({
        rowNumber: row.rowNumber,
        customerName: row.customerName,
        originalPhone: res.original,
        normalizedPhone: res.normalized,
      });
    } else {
      flaggedRows.push({
        rowNumber: row.rowNumber,
        customerName: row.customerName,
        originalPhone: res.original,
        category: res.category,
        reason: res.reason,
      });
    }

    if (res.normalized && !res.needsManualReview) {
      if (!byNormalized.has(res.normalized)) byNormalized.set(res.normalized, []);
      byNormalized.get(res.normalized)!.push({
        rowNumber: row.rowNumber,
        customerName: row.customerName,
        originalPhone: res.original,
      });
    }
  }

  const duplicates = Array.from(byNormalized.entries())
    .filter(([, list]) => list.length > 1)
    .map(([phone, list]) => ({ phone, rows: list }));

  return {
    totalRows: rows.length,
    validCount,
    autoCorrectedCount: correctedRows.length,
    flaggedCount: flaggedRows.length,
    duplicateCount: duplicates.length,
    flaggedRows,
    correctedRows,
    duplicates,
  };
}

/**
 * Resolves the canonical customer mobile number from the linked Customer record.
 * Never uses an outdated copied phone number from the Project or Site record when a linked Customer exists.
 */
export function resolveCanonicalCustomerPhone(
  project: { customerId?: string; customerPhone?: string },
  customerMap: Map<string, { phone?: string }>
): string | undefined {
  if (project.customerId) {
    const linkedCustomer = customerMap.get(project.customerId);
    if (linkedCustomer) {
      const canonical = (linkedCustomer.phone ?? '').trim();
      return canonical || undefined;
    }
  }
  const fallback = (project.customerPhone ?? '').trim();
  return fallback || undefined;
}

