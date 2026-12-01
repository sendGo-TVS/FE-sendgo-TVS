
import { isLkNumber, normalizeLk } from './phone';

export function getMaxCampaignRecipients(): number {
  const envVal = Number(import.meta.env.VITE_MAX_CAMPAIGN_RECIPIENTS);
  if (!Number.isFinite(envVal) || envVal <= 0) {
    throw new Error('VITE_MAX_CAMPAIGN_RECIPIENTS is not configured');
  }
  return Math.floor(envVal);
}

export interface CsvRecipientResult {
  valid: string[];
  invalid: string[];
  duplicatesRemoved: number;
  totalParsed: number;
}


export function parseRecipientCsv(csvText: string): CsvRecipientResult {
  if (!csvText || !csvText.trim()) {
    return { valid: [], invalid: [], duplicatesRemoved: 0, totalParsed: 0 };
  }

  // Split on newlines, commas, and semicolons, trimming each token
  const cells = csvText
    .split(/[\r\n,;]+/)
    .map((c) => c.replace(/["']/g, '').trim())
    .filter(Boolean);

  if (cells.length === 0) {
    return { valid: [], invalid: [], duplicatesRemoved: 0, totalParsed: 0 };
  }

  const validRaw: string[] = [];
  const invalid: string[] = [];

  cells.forEach((cell) => {
    if (isLkNumber(cell)) {
      validRaw.push(cell);
    } else {
      invalid.push(cell);
    }
  });

  const normalized = validRaw.map(normalizeLk);
  const unique = [...new Set(normalized)];
  const duplicatesRemoved = validRaw.length - unique.length;

  return {
    valid: unique,
    invalid,
    duplicatesRemoved,
    totalParsed: cells.length,
  };
}

/**
 * Splits manual recipient input from a textarea (whitespace, commas, or semicolons separated).
 */
export function parseManualRecipients(raw: string): string[] {
  return raw
    .split(/[\s,;]+/)
    .map((s) => s.trim())
    .filter(Boolean);
}
