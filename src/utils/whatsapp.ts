/**
 * Shared WhatsApp contact validation, normalization, message templating,
 * and click-to-chat URL generation helpers.
 * Safe for both browser and Node.js server runtimes.
 */

export function formatWhatsAppForStorage(raw: string | null | undefined): string {
  const input = String(raw ?? '').trim();
  if (!input) return '';

  // Remove common visual separators while preserving leading '+' if present
  let cleaned = input.replace(/[\s\-().]+/g, '');
  if (cleaned.startsWith('00')) {
    cleaned = `+${cleaned.slice(2)}`;
  }

  // Keep leading '+' followed strictly by digits
  if (cleaned.startsWith('+')) {
    const digits = cleaned.slice(1).replace(/\D/g, '');
    return digits ? `+${digits}` : '';
  }

  const digits = cleaned.replace(/\D/g, '');
  if (!digits) return '';

  // Preserve Nigerian country code if a local 11-digit mobile number is entered (e.g., 08012345678 -> +2348012345678)
  if (/^0[789][01]\d{8}$/.test(digits)) {
    return `+234${digits.slice(1)}`;
  }

  return `+${digits}`;
}

export function isValidWhatsAppNumber(raw: string | null | undefined): boolean {
  const input = String(raw ?? '').trim();
  if (!input) return false;
  // Reject alphabetic or unexpected characters
  if (!/^[+\d\s\-().]+$/.test(input)) return false;

  const formatted = formatWhatsAppForStorage(input);
  const digits = formatted.replace(/\D/g, '');
  // Standard international E.164 phone length is 7 to 15 digits
  return digits.length >= 7 && digits.length <= 15;
}

export function toWhatsAppDigits(raw: string | null | undefined): string | null {
  if (!isValidWhatsAppNumber(raw)) return null;
  const formatted = formatWhatsAppForStorage(raw);
  const digits = formatted.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15 ? digits : null;
}

export function buildApplicationReceivedWhatsAppMessage(
  customerName: string | null | undefined,
  serviceName: string | null | undefined
): string {
  const safeName = String(customerName || '').trim() || 'Valued Customer';
  const safeService = String(serviceName || '').trim() || 'your requested service';

  return [
    `Hello ${safeName},`,
    '',
    `MMS Digital Solution Team Network has successfully received your application for ${safeService}.`,
    '',
    'Your submission has been recorded, and you will be contacted regarding further updates.',
    '',
    'Thank you for choosing MMS Digital Solution Team Network.'
  ].join('\n');
}

export function buildWhatsAppChatUrl(
  rawNumber: string | null | undefined,
  message: string
): string | null {
  const digits = toWhatsAppDigits(rawNumber);
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
