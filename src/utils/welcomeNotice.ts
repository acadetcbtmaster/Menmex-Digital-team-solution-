import type {
  WelcomeNoticeContent,
  WelcomeNoticeDismissalState,
  WelcomeNoticeDisplayFrequency,
  WelcomeNoticeSection,
  WelcomeNoticeSectionIcon,
  WelcomeNoticeSectionKind
} from '../types/welcomeNotice.ts';

export const WELCOME_NOTICE_STORAGE_KEY = 'menmex_welcome_notice_dismissed_v1';

const ALLOWED_FREQUENCIES: WelcomeNoticeDisplayFrequency[] = [
  'every_visit',
  'once_per_device',
  'once_per_version'
];

const ALLOWED_KINDS: WelcomeNoticeSectionKind[] = [
  'intro',
  'step',
  'important',
  'closing',
  'general'
];

const ALLOWED_ICONS: WelcomeNoticeSectionIcon[] = [
  'shield-check',
  'user-plus',
  'layout-dashboard',
  'folder-open',
  'file-check',
  'credit-card',
  'alert-triangle',
  'check-circle',
  'info',
  'layers'
];

export function cloneWelcomeNoticeContent(content: WelcomeNoticeContent): WelcomeNoticeContent {
  return {
    ...content,
    sections: content.sections.map((s) => ({ ...s }))
  };
}

export const DEFAULT_WELCOME_NOTICE_CONTENT: WelcomeNoticeContent = {
  enabled: true,
  brandName: 'MENMEX DIGITAL SOLUTION TEAM',
  brandTagline: 'Your Trusted Platform for Digital Document Services',
  title: 'WELCOME TO MENMEX DIGITAL SOLUTION',
  subtitle: 'Your Trusted Platform for Digital Document Services.',
  buttonText: 'GOT IT – CONTINUE',
  displayFrequency: 'once_per_version',
  sections: [
    {
      id: 'sec-intro',
      kind: 'intro',
      icon: 'layers',
      heading: 'Welcome to Menmex Digital Solution Team!',
      body: 'We make it easier for you to access and request various academic, admission, clearance, identification and other essential document services online.'
    },
    {
      id: 'sec-step-1',
      kind: 'step',
      icon: 'user-plus',
      stepLabel: 'Step 1',
      heading: 'SIGN UP OR LOG IN',
      body: 'If you are a new user, click **Sign Up** to create an account.\n\nIf you already have an account, simply **log in** using your registered details.'
    },
    {
      id: 'sec-step-2',
      kind: 'step',
      icon: 'layout-dashboard',
      stepLabel: 'Step 2',
      heading: 'ACCESS DOCUMENT SERVICES',
      body: 'After successfully logging in, navigate to your **Dashboard** and locate **Document Service**.'
    },
    {
      id: 'sec-step-3',
      kind: 'step',
      icon: 'folder-open',
      stepLabel: 'Step 3',
      heading: 'SELECT YOUR DOCUMENT CATEGORY',
      body: 'Click on **Document Service**.\n\nYou will find the available categories, including:\n- Academic and Clearance Documents\n- Other Document Services'
    },
    {
      id: 'sec-step-4',
      kind: 'step',
      icon: 'file-check',
      stepLabel: 'Step 4',
      heading: 'SELECT YOUR REQUIRED DOCUMENT',
      body: 'Choose your preferred category to see the available document services.\n\nExamples of available services include:\n- Change of Course\n- JAMB Admission Letter\n- JAMB Original Result\n- Affidavit\n- Parent/Guardian Attestation\n- Local Government Certificate\n- Birth Certificate\n- NYSC Slip\n- And several other document-related services.'
    },
    {
      id: 'sec-step-5',
      kind: 'step',
      icon: 'credit-card',
      stepLabel: 'Step 5',
      heading: 'COMPLETE YOUR REQUEST',
      body: 'Select your preferred service, review its requirements, proceed with payment where applicable, and carefully provide the requested information.\n\nAfter submitting your application successfully, your request will be received for processing.'
    },
    {
      id: 'sec-important',
      kind: 'important',
      icon: 'alert-triangle',
      stepLabel: 'Important Notice',
      heading: 'IMPORTANT NOTICE',
      body: 'Please ensure that all information supplied is **correct and accurate**. Provide an **active WhatsApp number** where required so that you can receive updates regarding your document request.'
    },
    {
      id: 'sec-closing',
      kind: 'closing',
      icon: 'check-circle',
      heading: 'Thank you for choosing Menmex Digital Solution Team.',
      body: 'Making Digital Document Services Easier, Faster and More Accessible.'
    }
  ]
};

/**
 * Removes HTML tags, script/style payloads, and unsafe control characters
 * while keeping regular punctuation and optional newlines intact.
 */
export function sanitizePlainText(input: unknown, maxLength: number, allowNewlines = false): string {
  if (typeof input !== 'string') return '';
  let text = input
    // Drop script/style blocks completely including inner content
    .replace(/<(script|style|iframe|object|embed|svg|math)[^>]*>[\s\S]*?<\/\1>/gi, '')
    // Strip any remaining HTML tags
    .replace(/<[^>]*>/g, '')
    // Neutralize javascript:/vbscript:/data: pseudo-protocols if typed raw
    .replace(/\b(javascript|vbscript|data)\s*:/gi, '');

  // Normalize line endings and remove non-printable control chars
  text = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  if (allowNewlines) {
    text = text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
  } else {
    text = text.replace(/[\u0000-\u001F\u007F]/g, ' ').replace(/\s+/g, ' ');
  }

  return text.trim().slice(0, maxLength);
}

export function sanitizeSectionId(input: unknown, fallbackIndex: number): string {
  const raw = typeof input === 'string' ? input.trim() : '';
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned || `sec-${fallbackIndex + 1}`;
}

export function sanitizeWelcomeNoticeContent(
  input: unknown,
  fallback: WelcomeNoticeContent = DEFAULT_WELCOME_NOTICE_CONTENT
): WelcomeNoticeContent {
  const src = (input && typeof input === 'object' ? input : {}) as Record<string, unknown>;

  const frequencyRaw = String(src.displayFrequency || fallback.displayFrequency);
  const displayFrequency: WelcomeNoticeDisplayFrequency = ALLOWED_FREQUENCIES.includes(
    frequencyRaw as WelcomeNoticeDisplayFrequency
  )
    ? (frequencyRaw as WelcomeNoticeDisplayFrequency)
    : 'once_per_version';

  const rawSections = Array.isArray(src.sections) ? src.sections : fallback.sections;
  const seenIds = new Set<string>();
  const sections: WelcomeNoticeSection[] = [];

  for (let i = 0; i < Math.min(rawSections.length, 30); i++) {
    const rawSec = rawSections[i];
    if (!rawSec || typeof rawSec !== 'object') continue;
    const item = rawSec as Record<string, unknown>;
    let id = sanitizeSectionId(item.id, i);
    while (seenIds.has(id)) {
      id = `${id}-${i}`;
    }
    seenIds.add(id);

    const kindRaw = String(item.kind || 'general');
    const kind: WelcomeNoticeSectionKind = ALLOWED_KINDS.includes(kindRaw as WelcomeNoticeSectionKind)
      ? (kindRaw as WelcomeNoticeSectionKind)
      : 'general';

    const iconRaw = String(item.icon || (kind === 'important' ? 'alert-triangle' : kind === 'closing' ? 'check-circle' : 'info'));
    const icon: WelcomeNoticeSectionIcon = ALLOWED_ICONS.includes(iconRaw as WelcomeNoticeSectionIcon)
      ? (iconRaw as WelcomeNoticeSectionIcon)
      : 'info';

    const stepLabel = sanitizePlainText(item.stepLabel, 60, false);
    const heading = sanitizePlainText(item.heading, 180, false);
    const body = sanitizePlainText(item.body, 8000, true);

    if (!heading && !body) continue;

    sections.push({
      id,
      kind,
      icon,
      ...(stepLabel ? { stepLabel } : {}),
      heading,
      body
    });
  }

  return {
    enabled: typeof src.enabled === 'boolean' ? src.enabled : fallback.enabled,
    brandName: sanitizePlainText(src.brandName, 120, false) || fallback.brandName,
    brandTagline: sanitizePlainText(src.brandTagline, 180, false) || fallback.brandTagline,
    title: sanitizePlainText(src.title, 180, false) || fallback.title,
    subtitle: sanitizePlainText(src.subtitle, 300, false) || fallback.subtitle,
    buttonText: sanitizePlainText(src.buttonText, 80, false) || 'GOT IT – CONTINUE',
    displayFrequency,
    sections: sections.length > 0 ? sections : fallback.sections.map((s) => ({ ...s }))
  };
}

export function shouldShowWelcomeNotice(
  enabled: boolean,
  displayFrequency: WelcomeNoticeDisplayFrequency,
  publishedVersion: number,
  dismissedState: WelcomeNoticeDismissalState | null
): boolean {
  if (!enabled) return false;
  if (displayFrequency === 'every_visit') return true;
  if (!dismissedState) return true;
  if (displayFrequency === 'once_per_device') return false;
  // once_per_version
  return Number(dismissedState.dismissedVersion || 0) < Number(publishedVersion || 1);
}

export type InlineSegment =
  | { type: 'text'; value: string }
  | { type: 'bold'; value: string };

export function parseInlineBold(line: string): InlineSegment[] {
  const segments: InlineSegment[] = [];
  const regex = /\*\*([^*]+)\*\*/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = regex.exec(line)) !== null) {
    if (match.index > lastIndex) {
      segments.push({ type: 'text', value: line.slice(lastIndex, match.index) });
    }
    segments.push({ type: 'bold', value: match[1] });
    lastIndex = match.index + match[0].length;
  }

  if (lastIndex < line.length) {
    segments.push({ type: 'text', value: line.slice(lastIndex) });
  }

  return segments.length > 0 ? segments : [{ type: 'text', value: line }];
}

export type FormattedBlock =
  | { type: 'heading'; text: string }
  | { type: 'paragraph'; lines: string[] }
  | { type: 'bullet-list'; items: string[] }
  | { type: 'numbered-list'; items: string[] };

/**
 * Safely parses editor text into typed blocks for React rendering (no innerHTML).
 * Supports:
 *  - ## Heading
 *  - - Bullet item / * Bullet item
 *  - 1. Numbered step
 *  - **Bold text**
 *  - Blank lines separating paragraphs & single line breaks inside paragraphs
 */
export function parseFormattedBlocks(rawBody: string): FormattedBlock[] {
  const lines = String(rawBody || '').replace(/\r\n/g, '\n').split('\n');
  const blocks: FormattedBlock[] = [];

  let currentParagraph: string[] = [];
  let currentBullets: string[] = [];
  let currentNumbered: string[] = [];

  const flushParagraph = () => {
    if (currentParagraph.length > 0) {
      blocks.push({ type: 'paragraph', lines: currentParagraph });
      currentParagraph = [];
    }
  };
  const flushBullets = () => {
    if (currentBullets.length > 0) {
      blocks.push({ type: 'bullet-list', items: currentBullets });
      currentBullets = [];
    }
  };
  const flushNumbered = () => {
    if (currentNumbered.length > 0) {
      blocks.push({ type: 'numbered-list', items: currentNumbered });
      currentNumbered = [];
    }
  };

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed) {
      flushParagraph();
      flushBullets();
      flushNumbered();
      continue;
    }

    const headingMatch = trimmed.match(/^#{1,3}\s+(.+)$/);
    if (headingMatch) {
      flushParagraph();
      flushBullets();
      flushNumbered();
      blocks.push({ type: 'heading', text: headingMatch[1].trim() });
      continue;
    }

    const bulletMatch = trimmed.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      flushParagraph();
      flushNumbered();
      currentBullets.push(bulletMatch[1].trim());
      continue;
    }

    const numberedMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
    if (numberedMatch) {
      flushParagraph();
      flushBullets();
      currentNumbered.push(numberedMatch[1].trim());
      continue;
    }

    flushBullets();
    flushNumbered();
    currentParagraph.push(trimmed);
  }

  flushParagraph();
  flushBullets();
  flushNumbered();

  return blocks;
}

export function createEmptyNoticeSection(kind: WelcomeNoticeSectionKind = 'general'): WelcomeNoticeSection {
  const randomSuffix = Math.random().toString(36).slice(2, 8);
  const iconByKind: Record<WelcomeNoticeSectionKind, WelcomeNoticeSectionIcon> = {
    intro: 'layers',
    step: 'file-check',
    important: 'alert-triangle',
    closing: 'check-circle',
    general: 'info'
  };
  return {
    id: `sec-${Date.now().toString(36)}-${randomSuffix}`,
    kind,
    icon: iconByKind[kind],
    stepLabel: kind === 'step' ? 'Step' : kind === 'important' ? 'Important Notice' : '',
    heading: kind === 'important' ? 'IMPORTANT NOTICE' : kind === 'closing' ? 'Closing Message' : 'New Section Heading',
    body: kind === 'step' ? 'Describe what the user should do in this step.' : 'Enter your notice content here.'
  };
}
