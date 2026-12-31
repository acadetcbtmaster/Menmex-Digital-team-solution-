export type StatusMessageCategory =
  | 'received'
  | 'processing'
  | 'review_required'
  | 'approved'
  | 'completed'
  | 'rejected';

export interface StatusMessageTemplate {
  category: StatusMessageCategory;
  label: string;
  description: string;
  emailSubject: string;
  messageBody: string;
  badgeClass: string;
  dotClass: string;
  buttonClass: string;
  updatedAt?: string;
}

export const STATUS_MESSAGE_PLACEHOLDERS: { token: string; description: string }[] = [
  { token: '{{customerName}}', description: 'Applicant full name' },
  { token: '{{serviceTitle}}', description: 'Service or document title' },
  { token: '{{referenceNumber}}', description: 'Application reference number' },
  { token: '{{status}}', description: 'Current status label' },
  { token: '{{adminIntro}}', description: 'Position, name & code of the responding admin' },
  { token: '{{adminName}}', description: 'Logged-in admin name' },
  { token: '{{adminUsername}}', description: 'Logged-in admin username' },
  { token: '{{adminRole}}', description: 'Logged-in admin role/title' },
  { token: '{{adminCode}}', description: 'Logged-in admin unique code' },
  { token: '{{note}}', description: 'Optional note, correction reason, or update details' },
  { token: '{{brandName}}', description: 'MENMEX DIGITAL SOLUTION TEAM' }
];

export const DEFAULT_STATUS_MESSAGE_TEMPLATES: StatusMessageTemplate[] = [
  {
    category: 'received',
    label: 'New / Received',
    description: 'Used when an application has just been submitted and received.',
    emailSubject: 'Application Received — {{serviceTitle}} ({{referenceNumber}})',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    dotClass: 'bg-red-500',
    buttonClass: 'bg-red-600 hover:bg-red-700 text-white',
    messageBody: [
      'Hello {{customerName}},',
      '',
      '{{brandName}} has successfully received your application for {{serviceTitle}} (Reference: {{referenceNumber}}).',
      '',
      '{{adminIntro}}',
      '',
      'Your submission is now in our queue and will be reviewed shortly. We will notify you as soon as processing begins.',
      '{{note}}',
      'Thank you for choosing {{brandName}}.'
    ].join('\n')
  },
  {
    category: 'processing',
    label: 'Processing',
    description: 'Used while an administrator is actively working on or verifying a request.',
    emailSubject: 'Now Processing — {{serviceTitle}} ({{referenceNumber}})',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    dotClass: 'bg-blue-500',
    buttonClass: 'bg-blue-600 hover:bg-blue-700 text-white',
    messageBody: [
      'Hello {{customerName}},',
      '',
      'Your application for {{serviceTitle}} (Reference: {{referenceNumber}}) is currently being processed by {{brandName}}.',
      '',
      '{{adminIntro}}',
      '',
      'Please remain reachable on WhatsApp and email in case any additional verification is required.',
      '{{note}}',
      'Thank you for your patience and for choosing {{brandName}}.'
    ].join('\n')
  },
  {
    category: 'review_required',
    label: 'Required Review',
    description: 'Used when an applicant needs to review information, submit a correction, or provide missing details.',
    emailSubject: 'Action / Review Required — {{serviceTitle}} ({{referenceNumber}})',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
    buttonClass: 'bg-amber-600 hover:bg-amber-700 text-white',
    messageBody: [
      'Hello {{customerName}},',
      '',
      'Your application for {{serviceTitle}} (Reference: {{referenceNumber}}) requires your review before {{brandName}} can proceed.',
      '',
      '{{adminIntro}}',
      '{{note}}',
      'Please reply to this message or log in to your portal account to provide the requested update as soon as possible.',
      '',
      'Thank you for choosing {{brandName}}.'
    ].join('\n')
  },
  {
    category: 'approved',
    label: 'Successful / Approved',
    description: 'Used when an application has been approved and the document or output is ready.',
    emailSubject: 'Approved & Ready — {{serviceTitle}} ({{referenceNumber}})',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
    buttonClass: 'bg-emerald-600 hover:bg-emerald-700 text-white',
    messageBody: [
      'Hello {{customerName}},',
      '',
      'Good news! Your application for {{serviceTitle}} (Reference: {{referenceNumber}}) has been successfully approved by {{brandName}}.',
      '',
      '{{adminIntro}}',
      '{{note}}',
      'Your approved document/details are ready. Please check your portal dashboard or email for access instructions.',
      '',
      'Thank you for choosing {{brandName}}.'
    ].join('\n')
  },
  {
    category: 'completed',
    label: 'Completed',
    description: 'Used when processing and delivery are completely finished.',
    emailSubject: 'Completed & Delivered — {{serviceTitle}} ({{referenceNumber}})',
    badgeClass: 'bg-emerald-100 text-emerald-800 border-emerald-300',
    dotClass: 'bg-emerald-600',
    buttonClass: 'bg-emerald-700 hover:bg-emerald-800 text-white',
    messageBody: [
      'Hello {{customerName}},',
      '',
      'Your application for {{serviceTitle}} (Reference: {{referenceNumber}}) has been completed and delivered by {{brandName}}.',
      '',
      '{{adminIntro}}',
      '{{note}}',
      'Please confirm receipt and let us know if you need any further assistance.',
      '',
      'Thank you for choosing {{brandName}}.'
    ].join('\n')
  },
  {
    category: 'rejected',
    label: 'Rejected / Cancelled',
    description: 'Used when a request cannot be processed or has been cancelled.',
    emailSubject: 'Application Update — {{serviceTitle}} ({{referenceNumber}})',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
    dotClass: 'bg-rose-600',
    buttonClass: 'bg-rose-600 hover:bg-rose-700 text-white',
    messageBody: [
      'Hello {{customerName}},',
      '',
      'We are writing regarding your application for {{serviceTitle}} (Reference: {{referenceNumber}}) with {{brandName}}.',
      '',
      '{{adminIntro}}',
      '',
      'Unfortunately, this request could not be completed at this time.',
      '{{note}}',
      'If you have questions or wish to resubmit with corrected information, please reply directly to this message.',
      '',
      'Regards,',
      '{{brandName}}'
    ].join('\n')
  }
];

export const STATUS_MESSAGE_CATEGORY_ORDER: StatusMessageCategory[] = [
  'received',
  'processing',
  'review_required',
  'approved',
  'completed',
  'rejected'
];

export function resolveStatusMessageCategory(status?: string | null): StatusMessageCategory {
  const s = String(status || '').trim().toLowerCase();
  if (!s) return 'received';
  if (s.includes('reject') || s.includes('cancel') || s.includes('fail') || s.includes('declin')) {
    return 'rejected';
  }
  if (
    s.includes('correction') ||
    s.includes('review required') ||
    s.includes('requires review') ||
    s.includes('additional') ||
    s.includes('supporting') ||
    s.includes('incomplete') ||
    s.includes('awaiting payment')
  ) {
    return 'review_required';
  }
  if (s === 'completed' || s === 'delivered' || s === 'resolved' || s === 'issued') {
    return 'completed';
  }
  if (
    s === 'approved' ||
    s === 'document ready' ||
    s === 'ready' ||
    s === 'ready for collection' ||
    s === 'ready for approval' ||
    s === 'successful'
  ) {
    return 'approved';
  }
  if (
    s === 'processing' ||
    s === 'under review' ||
    s === 'in progress' ||
    s === 'in review' ||
    s === 'reviewing' ||
    s === 'payment confirmed'
  ) {
    return 'processing';
  }
  return 'received';
}

export interface AdminMessageActor {
  id?: string | null;
  username?: string | null;
  name?: string | null;
  roleLabel?: string | null;
  adminCode?: string | null;
  isSuperAdmin?: boolean;
}

const RESERVED_CEO_TITLE_RE = /^(super\s*admin(istrator)?(\s*\(founder\s*&\s*ceo\))?|founder(\s*&\s*ceo)?|ceo)$/i;

function resolveStrictSuperAdmin(actor?: AdminMessageActor | null): boolean {
  if (!actor) return false;
  const cleanId = String(actor.id || '').trim();
  if (cleanId) {
    return cleanId === 'admin';
  }
  return actor.isSuperAdmin === true;
}

function resolveDisplayRoleForSubAdmin(rawRole: string): string {
  const cleaned = String(rawRole || '').trim();
  if (!cleaned || RESERVED_CEO_TITLE_RE.test(cleaned)) {
    return 'Admin';
  }
  return cleaned;
}

export function buildAdminIntroLine(actor?: AdminMessageActor | null): string {
  if (!actor || (!actor.name && !actor.username && !actor.roleLabel && !actor.adminCode && !actor.isSuperAdmin && !actor.id)) {
    return '';
  }
  const actorName = String(actor.name || '').trim();
  const rawRole = String(actor.roleLabel || '').trim();
  const rawUsername = String(actor.username || '').trim();
  const isSuper = resolveStrictSuperAdmin(actor);
  const code = String(actor.adminCode || '').trim();

  if (isSuper) {
    const codeSegment = code ? ` [Code: ${code}]` : ' [Code: SA-001]';
    return `I am ${actorName || 'Isaiah'} — Super Admin (Founder & CEO)${codeSegment}, handling your request now.`;
  }

  const role = resolveDisplayRoleForSubAdmin(rawRole);
  const displayName = actorName || 'Team Officer';
  const idParts: string[] = [];
  if (rawUsername && !rawUsername.includes('@') && rawUsername.toLowerCase() !== 'admin') {
    idParts.push(`@${rawUsername}`);
  }
  if (code && code.toUpperCase() !== 'SA-001') {
    idParts.push(`Code: ${code}`);
  }
  const idSegment = idParts.length > 0 ? ` (${idParts.join(' | ')})` : '';
  return `I am ${displayName} — ${role}${idSegment}, responding to your request now.`;
}

export function renderStatusMessageTemplate(
  rawTemplate: string,
  vars: {
    customerName?: string | null;
    serviceTitle?: string | null;
    referenceNumber?: string | null;
    status?: string | null;
    note?: string | null;
    brandName?: string | null;
    actor?: AdminMessageActor | null;
  }
): string {
  const brandName = String(vars.brandName || '').trim() || 'MENMEX DIGITAL SOLUTION TEAM';
  const customerName = String(vars.customerName || '').trim() || 'Valued Customer';
  const serviceTitle = String(vars.serviceTitle || '').trim() || 'your requested service';
  const referenceNumber = String(vars.referenceNumber || '').trim() || 'N/A';
  const status = String(vars.status || '').trim() || 'Update';
  const rawNote = String(vars.note || '').trim();
  const noteBlock = rawNote ? `\nNote: ${rawNote}\n` : '';
  const isSuper = resolveStrictSuperAdmin(vars.actor);
  const adminIntro = buildAdminIntroLine(vars.actor);
  const adminName = String(vars.actor?.name || '').trim() || (isSuper ? 'Isaiah' : 'Administrator');
  const adminUsername = String(vars.actor?.username || '').trim() || (isSuper ? 'admin' : '');
  const adminRole = isSuper
    ? 'Super Admin (Founder & CEO)'
    : resolveDisplayRoleForSubAdmin(String(vars.actor?.roleLabel || ''));
  const rawCode = String(vars.actor?.adminCode || '').trim();
  const adminCode = isSuper ? (rawCode || 'SA-001') : (rawCode.toUpperCase() === 'SA-001' ? '' : rawCode);

  let rendered = String(rawTemplate || '');
  rendered = rendered
    .replace(/\{\{\s*customerName\s*\}\}/gi, customerName)
    .replace(/\{\{\s*serviceTitle\s*\}\}/gi, serviceTitle)
    .replace(/\{\{\s*referenceNumber\s*\}\}/gi, referenceNumber)
    .replace(/\{\{\s*status\s*\}\}/gi, status)
    .replace(/\{\{\s*brandName\s*\}\}/gi, brandName)
    .replace(/\{\{\s*adminIntro\s*\}\}/gi, adminIntro)
    .replace(/\{\{\s*adminName\s*\}\}/gi, adminName)
    .replace(/\{\{\s*adminUsername\s*\}\}/gi, adminUsername)
    .replace(/\{\{\s*adminRole\s*\}\}/gi, adminRole)
    .replace(/\{\{\s*adminCode\s*\}\}/gi, adminCode)
    .replace(/\{\{\s*note\s*\}\}/gi, noteBlock);

  // Clean up excessive blank lines if optional tokens were empty
  return rendered.replace(/\n{3,}/g, '\n\n').trim();
}

export function sanitizeStatusMessageTemplates(raw: unknown): StatusMessageTemplate[] {
  const incomingList = Array.isArray(raw) ? raw : [];
  const byCategory = new Map<string, any>();
  for (const item of incomingList) {
    if (item && typeof item === 'object' && typeof (item as any).category === 'string') {
      byCategory.set((item as any).category, item);
    }
  }

  return DEFAULT_STATUS_MESSAGE_TEMPLATES.map((def) => {
    const match = byCategory.get(def.category);
    if (!match) return { ...def };
    const emailSubject =
      typeof match.emailSubject === 'string' && match.emailSubject.trim()
        ? match.emailSubject.trim().slice(0, 200)
        : def.emailSubject;
    const messageBody =
      typeof match.messageBody === 'string' && match.messageBody.trim()
        ? match.messageBody.trim().slice(0, 4000)
        : def.messageBody;
    return {
      ...def,
      emailSubject,
      messageBody,
      updatedAt: typeof match.updatedAt === 'string' ? match.updatedAt : undefined
    };
  });
}
