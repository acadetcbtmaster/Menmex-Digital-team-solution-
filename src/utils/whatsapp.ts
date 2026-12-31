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

export interface AdminWhatsAppActor {
  id?: string | null;
  username?: string | null;
  name?: string | null;
  roleLabel?: string | null;
  adminCode?: string | null;
  isSuperAdmin?: boolean;
}

const RESERVED_CEO_TITLE_RE = /^(super\s*admin(istrator)?(\s*\(founder\s*&\s*ceo\))?|founder(\s*&\s*ceo)?|ceo)$/i;

export interface WhatsAppApplicationMessageOptions {
  referenceNumber?: string | null;
  actor?: AdminWhatsAppActor | null;
}

export function buildApplicationReceivedWhatsAppMessage(
  customerName: string | null | undefined,
  serviceName: string | null | undefined,
  options?: WhatsAppApplicationMessageOptions
): string {
  const safeName = String(customerName || '').trim() || 'Valued Customer';
  const safeService = String(serviceName || '').trim() || 'your requested service';
  const ref = String(options?.referenceNumber || '').trim();
  const refSuffix = ref ? ` (Reference: ${ref})` : '';

  const actor = options?.actor;
  let responderLine = '';
  if (actor && (actor.name || actor.username || actor.roleLabel || actor.adminCode || actor.isSuperAdmin || actor.id)) {
    const actorName = String(actor.name || '').trim();
    const rawRole = String(actor.roleLabel || '').trim();
    const rawUsername = String(actor.username || '').trim();
    const cleanId = String(actor.id || '').trim();
    const isSuper = cleanId ? cleanId === 'admin' : actor.isSuperAdmin === true;
    const code = String(actor.adminCode || '').trim();

    if (isSuper) {
      const displayName = actorName || 'Isaiah';
      const codeSegment = code ? ` [Code: ${code}]` : ' [Code: SA-001]';
      responderLine = `I am ${displayName} — Super Admin (Founder & CEO)${codeSegment}, handling your request now.`;
    } else {
      const role = !rawRole || RESERVED_CEO_TITLE_RE.test(rawRole) ? 'Admin' : rawRole;
      const displayName = actorName || 'Team Officer';
      const idParts: string[] = [];
      if (rawUsername && !rawUsername.includes('@') && rawUsername.toLowerCase() !== 'admin') {
        idParts.push(`@${rawUsername}`);
      }
      if (code && code.toUpperCase() !== 'SA-001') {
        idParts.push(`Code: ${code}`);
      }
      const idSegment = idParts.length > 0 ? ` (${idParts.join(' | ')})` : '';
      responderLine = `I am ${displayName} — ${role}${idSegment}, responding to your request now.`;
    }
  }

  const lines = [
    `Hello ${safeName},`,
    '',
    `MENMEX DIGITAL SOLUTION TEAM has successfully received your application for ${safeService}${refSuffix}.`
  ];

  if (responderLine) {
    lines.push('', responderLine);
  }

  lines.push(
    '',
    'Your submission has been recorded, and we will keep you updated regarding the progress of your request.',
    '',
    'Thank you for choosing MENMEX DIGITAL SOLUTION TEAM.'
  );

  return lines.join('\n');
}

export function buildWhatsAppChatUrl(
  rawNumber: string | null | undefined,
  message: string
): string | null {
  const digits = toWhatsAppDigits(rawNumber);
  if (!digits) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
