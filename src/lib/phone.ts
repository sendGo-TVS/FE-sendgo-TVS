// Sri Lankan WhatsApp numbers: +947XXXXXXXX or 947XXXXXXXX (94 numbers only)
const LK = /^\+?947\d{8}$/;

// Validates whether the given string is a valid Sri Lankan number starting with 94
export function isLkNumber(raw: string): boolean {
  return LK.test(raw.replace(/[\s-]/g, ''));
}

// Normalizes number to 94XXXXXXXXX format expected by WhatsApp API
export function normalizeLk(raw: string): string {
  return raw.replace(/[\s-]/g, '').replace(/^\+/, '');
}
