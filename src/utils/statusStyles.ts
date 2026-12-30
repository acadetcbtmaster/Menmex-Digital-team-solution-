export type RequestStatusCategory =
  | 'new'
  | 'processing'
  | 'completed'
  | 'waiting'
  | 'rejected';

export interface RequestStatusStyle {
  category: RequestStatusCategory;
  badgeClass: string;
  dotClass: string;
  borderClass: string;
  labelClass: string;
  rowAccentClass: string;
}

const STYLES: Record<RequestStatusCategory, RequestStatusStyle> = {
  new: {
    category: 'new',
    badgeClass: 'bg-red-50 text-red-700 border-red-200',
    dotClass: 'bg-red-500',
    borderClass: 'border-red-200',
    labelClass: 'text-red-700',
    rowAccentClass: 'border-l-4 border-l-red-500'
  },
  processing: {
    category: 'processing',
    badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
    dotClass: 'bg-blue-500',
    borderClass: 'border-blue-200',
    labelClass: 'text-blue-700',
    rowAccentClass: 'border-l-4 border-l-blue-500'
  },
  completed: {
    category: 'completed',
    badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
    dotClass: 'bg-emerald-500',
    borderClass: 'border-emerald-200',
    labelClass: 'text-emerald-700',
    rowAccentClass: 'border-l-4 border-l-emerald-500'
  },
  waiting: {
    category: 'waiting',
    badgeClass: 'bg-amber-50 text-amber-800 border-amber-200',
    dotClass: 'bg-amber-500',
    borderClass: 'border-amber-200',
    labelClass: 'text-amber-800',
    rowAccentClass: 'border-l-4 border-l-amber-500'
  },
  rejected: {
    category: 'rejected',
    badgeClass: 'bg-rose-100 text-rose-800 border-rose-300',
    dotClass: 'bg-rose-600',
    borderClass: 'border-rose-300',
    labelClass: 'text-rose-800',
    rowAccentClass: 'border-l-4 border-l-rose-600'
  }
};

export function getRequestStatusCategory(status?: string | null): RequestStatusCategory {
  const s = String(status || '').trim().toLowerCase();
  if (!s) return 'new';

  if (
    s.includes('reject') ||
    s.includes('cancel') ||
    s.includes('fail') ||
    s.includes('declin')
  ) {
    return 'rejected';
  }

  if (
    s.includes('correction') ||
    s.includes('awaiting payment') ||
    s.includes('form incomplete') ||
    s.includes('incomplete') ||
    s.includes('awaiting additional') ||
    s.includes('awaiting supporting')
  ) {
    return 'waiting';
  }

  if (
    s === 'completed' ||
    s === 'approved' ||
    s === 'resolved' ||
    s === 'document ready' ||
    s === 'ready' ||
    s === 'ready for collection' ||
    s === 'ready for approval' ||
    s === 'issued' ||
    s === 'delivered' ||
    s === 'paid' ||
    s === 'verified'
  ) {
    return 'completed';
  }

  if (
    s === 'processing' ||
    s === 'under review' ||
    s === 'in progress' ||
    s === 'in review' ||
    s === 'reviewing' ||
    s === 'payment confirmed' ||
    s === 'responded'
  ) {
    return 'processing';
  }

  // New / Submitted / Pending / Awaiting Review / Awaiting Processing / Form Submitted / Unread
  return 'new';
}

export function getRequestStatusStyle(status?: string | null): RequestStatusStyle {
  return STYLES[getRequestStatusCategory(status)];
}

export function getRequestStatusBadgeClasses(status?: string | null): string {
  return getRequestStatusStyle(status).badgeClass;
}

export interface AdminAttributionFields {
  startedByAdminId?: string | null;
  startedByAdminName?: string | null;
  startedByAdminRole?: string | null;
  startedByAdminCode?: string | null;
  startedAt?: string | null;
  completedByAdminId?: string | null;
  completedByAdminName?: string | null;
  completedByAdminRole?: string | null;
  completedByAdminCode?: string | null;
  completedAt?: string | null;
}

export function formatAdminActorLabel(
  name?: string | null,
  role?: string | null,
  code?: string | null
): string {
  const cleanName = String(name || '').trim();
  const cleanRole = String(role || '').trim();
  const cleanCode = String(code || '').trim();
  if (!cleanName && !cleanCode) return '';

  const isSuper = /super\s*admin/i.test(cleanRole);
  let headline = '';
  if (isSuper) {
    headline = `${cleanName || 'Super Admin'} — ${cleanRole || 'Super Admin (Founder & CEO)'}`;
  } else if (cleanRole && cleanName && !cleanName.toLowerCase().startsWith(cleanRole.toLowerCase())) {
    headline = `${cleanRole} ${cleanName}`;
  } else {
    headline = cleanName || cleanRole;
  }

  return cleanCode ? `${headline} [${cleanCode}]` : headline;
}

export function getAttributionSummary(record: AdminAttributionFields | null | undefined): {
  hasAny: boolean;
  sameActor: boolean;
  startedLabel: string;
  completedLabel: string;
  compactText: string;
} {
  if (!record) {
    return { hasAny: false, sameActor: false, startedLabel: '', completedLabel: '', compactText: '' };
  }

  const startedLabel = formatAdminActorLabel(
    record.startedByAdminName,
    record.startedByAdminRole,
    record.startedByAdminCode
  );
  const completedLabel = formatAdminActorLabel(
    record.completedByAdminName,
    record.completedByAdminRole,
    record.completedByAdminCode
  );

  if (!startedLabel && !completedLabel) {
    return { hasAny: false, sameActor: false, startedLabel: '', completedLabel: '', compactText: '' };
  }

  const sameActor = Boolean(
    startedLabel &&
      completedLabel &&
      ((record.startedByAdminId &&
        record.completedByAdminId &&
        record.startedByAdminId === record.completedByAdminId) ||
        (record.startedByAdminCode &&
          record.completedByAdminCode &&
          record.startedByAdminCode === record.completedByAdminCode) ||
        startedLabel === completedLabel)
  );

  let compactText = '';
  if (sameActor) {
    compactText = `Started & Completed by ${completedLabel}`;
  } else if (startedLabel && completedLabel) {
    compactText = `Started by ${startedLabel} · Completed by ${completedLabel}`;
  } else if (completedLabel) {
    compactText = `Completed by ${completedLabel}`;
  } else {
    compactText = `Started by ${startedLabel}`;
  }

  return {
    hasAny: true,
    sameActor,
    startedLabel,
    completedLabel,
    compactText
  };
}
