export type WelcomeNoticeDisplayFrequency =
  | 'every_visit'
  | 'once_per_device'
  | 'once_per_version';

export type WelcomeNoticeSectionKind =
  | 'intro'
  | 'step'
  | 'important'
  | 'closing'
  | 'general';

export type WelcomeNoticeSectionIcon =
  | 'shield-check'
  | 'user-plus'
  | 'layout-dashboard'
  | 'folder-open'
  | 'file-check'
  | 'credit-card'
  | 'alert-triangle'
  | 'check-circle'
  | 'info'
  | 'layers';

export interface WelcomeNoticeSection {
  id: string;
  kind: WelcomeNoticeSectionKind;
  icon: WelcomeNoticeSectionIcon;
  stepLabel?: string;
  heading: string;
  body: string;
}

export interface WelcomeNoticeContent {
  enabled: boolean;
  brandName: string;
  brandTagline: string;
  title: string;
  subtitle: string;
  buttonText: string;
  displayFrequency: WelcomeNoticeDisplayFrequency;
  sections: WelcomeNoticeSection[];
}

export interface WelcomeNoticeRecord {
  draft: WelcomeNoticeContent;
  published: WelcomeNoticeContent;
  publishedVersion: number;
  draftUpdatedAt: string | null;
  draftUpdatedBy: string | null;
  publishedAt: string | null;
  publishedBy: string | null;
  updatedAt: string;
}

export interface WelcomeNoticePublicPayload {
  enabled: boolean;
  publishedVersion: number;
  publishedAt: string | null;
  notice: WelcomeNoticeContent | null;
}

export interface WelcomeNoticeDismissalState {
  dismissedAt: string;
  dismissedVersion: number;
}
