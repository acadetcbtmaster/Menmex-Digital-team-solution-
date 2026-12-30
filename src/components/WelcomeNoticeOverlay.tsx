import React, { useEffect, useRef } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CreditCard,
  Eye,
  FileCheck2,
  FolderOpen,
  Info,
  Layers,
  LayoutDashboard,
  ShieldCheck,
  UserPlus,
  X
} from 'lucide-react';
import type {
  WelcomeNoticeContent,
  WelcomeNoticeSection,
  WelcomeNoticeSectionIcon
} from '../types/welcomeNotice.ts';
import { parseFormattedBlocks, parseInlineBold } from '../utils/welcomeNotice.ts';

interface WelcomeNoticeOverlayProps {
  notice: WelcomeNoticeContent;
  publishedVersion?: number;
  isPreview?: boolean;
  onDismiss: () => void;
}

const ICON_MAP: Record<WelcomeNoticeSectionIcon, React.ComponentType<{ className?: string }>> = {
  'shield-check': ShieldCheck,
  'user-plus': UserPlus,
  'layout-dashboard': LayoutDashboard,
  'folder-open': FolderOpen,
  'file-check': FileCheck2,
  'credit-card': CreditCard,
  'alert-triangle': AlertTriangle,
  'check-circle': CheckCircle2,
  info: Info,
  layers: Layers
};

function renderInlineSegments(text: string): React.ReactNode {
  return parseInlineBold(text).map((seg, idx) =>
    seg.type === 'bold' ? (
      <strong key={idx} className="font-semibold text-[#0B1F3A]">
        {seg.value}
      </strong>
    ) : (
      <React.Fragment key={idx}>{seg.value}</React.Fragment>
    )
  );
}

function renderFormattedBody(body: string, isCentered = false): React.ReactNode {
  const blocks = parseFormattedBlocks(body);
  return (
    <div className={`space-y-3 text-sm sm:text-[15px] leading-relaxed text-slate-600 ${isCentered ? 'text-center' : ''}`}>
      {blocks.map((block, index) => {
        if (block.type === 'heading') {
          return (
            <h4 key={index} className="text-sm sm:text-base font-bold text-[#0B1F3A] pt-1">
              {renderInlineSegments(block.text)}
            </h4>
          );
        }
        if (block.type === 'bullet-list') {
          return (
            <ul
              key={index}
              className={`space-y-1.5 pl-1 ${isCentered ? 'inline-block text-left' : ''}`}
            >
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="flex items-start gap-2.5 text-slate-700">
                  <span
                    aria-hidden="true"
                    className="mt-2 h-1.5 w-1.5 rounded-full bg-sky-500 shrink-0"
                  />
                  <span>{renderInlineSegments(item)}</span>
                </li>
              ))}
            </ul>
          );
        }
        if (block.type === 'numbered-list') {
          return (
            <ol
              key={index}
              className={`space-y-1.5 ${isCentered ? 'inline-block text-left' : ''}`}
            >
              {block.items.map((item, itemIdx) => (
                <li key={itemIdx} className="flex items-start gap-2.5 text-slate-700">
                  <span className="font-semibold text-sky-700 font-mono-nums shrink-0 min-w-[1.25rem]">
                    {itemIdx + 1}.
                  </span>
                  <span>{renderInlineSegments(item)}</span>
                </li>
              ))}
            </ol>
          );
        }
        return (
          <p key={index}>
            {block.lines.map((line, lineIdx) => (
              <React.Fragment key={lineIdx}>
                {lineIdx > 0 && <br />}
                {renderInlineSegments(line)}
              </React.Fragment>
            ))}
          </p>
        );
      })}
    </div>
  );
}

const BrandSymbol: React.FC = () => (
  <svg
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className="w-10 h-10 sm:w-11 sm:h-11 shrink-0"
    aria-hidden="true"
  >
    <rect width="40" height="40" rx="12" fill="url(#menmexLogoGrad)" />
    <path
      d="M12.5 14.5C12.5 13.3954 13.3954 12.5 14.5 12.5H21.5L27.5 18.5V25.5C27.5 26.6046 26.6046 27.5 25.5 27.5H14.5C13.3954 27.5 12.5 26.6046 12.5 25.5V14.5Z"
      stroke="white"
      strokeWidth="2"
      strokeLinejoin="round"
    />
    <path
      d="M21 12.5V19H27.5"
      stroke="#BAE6FD"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    />
    <path
      d="M16.5 21.5H23.5M16.5 24.5H20.5"
      stroke="#E0F2FE"
      strokeWidth="2"
      strokeLinecap="round"
    />
    <defs>
      <linearGradient id="menmexLogoGrad" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
        <stop stopColor="#38BDF8" />
        <stop offset="1" stopColor="#0284C7" />
      </linearGradient>
    </defs>
  </svg>
);

const SectionCard: React.FC<{ section: WelcomeNoticeSection }> = ({ section }) => {
  const Icon = ICON_MAP[section.icon] || Info;

  if (section.kind === 'intro') {
    return (
      <section className="rounded-2xl bg-white border border-sky-200/80 p-5 sm:p-6 shadow-[0_6px_24px_-16px_rgba(2,132,199,0.28)]">
        <div className="flex items-start gap-3.5 sm:gap-4">
          <div className="w-10 h-10 rounded-xl bg-sky-50 border border-sky-200/80 text-sky-600 flex items-center justify-center shrink-0">
            <Icon className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            {section.stepLabel && (
              <div className="text-xs font-semibold text-sky-700">
                {section.stepLabel}
              </div>
            )}
            {section.heading && (
              <h3 className="text-base sm:text-lg font-bold text-[#0B1F3A] text-balance">
                {section.heading}
              </h3>
            )}
            {section.body && renderFormattedBody(section.body)}
          </div>
        </div>
      </section>
    );
  }

  if (section.kind === 'important') {
    return (
      <section className="rounded-2xl bg-[#FFFBEB] border border-amber-200/90 p-5 sm:p-6">
        <div className="flex items-start gap-3.5 sm:gap-4">
          <div className="w-10 h-10 rounded-xl bg-amber-100/90 border border-amber-200 text-amber-700 flex items-center justify-center shrink-0">
            <Icon className="w-5 h-5" />
          </div>
          <div className="min-w-0 flex-1 space-y-2">
            {section.heading && (
              <h3 className="text-sm sm:text-base font-bold text-amber-950 tracking-tight">
                {section.heading}
              </h3>
            )}
            {section.body && (
              <div className="text-amber-950/90">
                {renderFormattedBody(section.body)}
              </div>
            )}
          </div>
        </div>
      </section>
    );
  }

  if (section.kind === 'closing') {
    return (
      <section className="rounded-2xl bg-gradient-to-br from-[#F0F9FF] via-white to-[#E0F2FE]/60 border border-sky-200/80 p-6 sm:p-7 text-center">
        <div className="mx-auto w-11 h-11 rounded-2xl bg-sky-600 text-white flex items-center justify-center mb-3">
          <Icon className="w-5 h-5" />
        </div>
        {section.heading && (
          <h3 className="text-base sm:text-lg font-bold text-[#0B1F3A] max-w-xl mx-auto text-balance">
            {section.heading}
          </h3>
        )}
        {section.body && (
          <div className="mt-2 max-w-xl mx-auto">
            {renderFormattedBody(section.body, true)}
          </div>
        )}
      </section>
    );
  }

  // 'step' and 'general'
  return (
    <section className="rounded-2xl bg-white border border-slate-200/90 hover:border-sky-200 transition-colors p-5 sm:p-6">
      <div className="flex items-start gap-3.5 sm:gap-4">
        <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#E0F2FE] to-[#F0F9FF] border border-sky-200/80 text-sky-700 flex items-center justify-center shrink-0">
          <Icon className="w-5 h-5" />
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          {section.stepLabel && (
            <div className="text-xs font-semibold text-sky-700 font-mono-nums">
              {section.stepLabel}
            </div>
          )}
          {section.heading && (
            <h3 className="text-sm sm:text-base font-bold text-[#0B1F3A] tracking-tight">
              {section.heading}
            </h3>
          )}
          {section.body && renderFormattedBody(section.body)}
        </div>
      </div>
    </section>
  );
};

export const WelcomeNoticeOverlay: React.FC<WelcomeNoticeOverlayProps> = ({
  notice,
  publishedVersion,
  isPreview = false,
  onDismiss
}) => {
  const continueBtnRef = useRef<HTMLButtonElement | null>(null);
  const scrollAreaRef = useRef<HTMLDivElement | null>(null);

  // Lock background scrolling and prevent interaction behind the modal overlay
  useEffect(() => {
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const timer = window.setTimeout(() => {
      if (scrollAreaRef.current) {
        scrollAreaRef.current.scrollTop = 0;
      }
    }, 0);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isPreview && e.key === 'Escape') {
        onDismiss();
      }
    };
    window.addEventListener('keydown', handleKeyDown);

    return () => {
      window.clearTimeout(timer);
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isPreview, onDismiss]);

  const introSections = notice.sections.filter((s) => s.kind === 'intro');
  const stepSections = notice.sections.filter((s) => s.kind === 'step');
  const otherSections = notice.sections.filter(
    (s) => s.kind !== 'intro' && s.kind !== 'step' && s.kind !== 'important' && s.kind !== 'closing'
  );
  const importantSections = notice.sections.filter((s) => s.kind === 'important');
  const closingSections = notice.sections.filter((s) => s.kind === 'closing');

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="menmex-welcome-notice-title"
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 md:p-8 bg-[#0B1F3A]/45 backdrop-blur-[2px] overflow-hidden"
    >
      <div className="relative flex flex-col w-full max-w-[92vw] sm:max-w-xl md:max-w-2xl max-h-[78dvh] sm:max-h-[82vh] rounded-2xl sm:rounded-3xl bg-gradient-to-b from-[#F0F9FF] via-white to-[#F8FAFC] text-[#0F172A] shadow-2xl border border-sky-200/80 overflow-hidden">
        {/* Optional Preview Mode Bar */}
        {isPreview && (
          <div className="shrink-0 bg-[#0B1F3A] text-sky-100 border-b border-sky-400/30 px-4 py-2 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-[11px] sm:text-xs font-medium min-w-0">
              <Eye className="w-3.5 h-3.5 text-sky-300 shrink-0" />
              <span className="truncate">
                Preview Mode · Showing your current draft
              </span>
            </div>
            <button
              type="button"
              onClick={onDismiss}
              className="min-h-[32px] px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer whitespace-nowrap shrink-0 transition-colors"
            >
              <X className="w-3.5 h-3.5" />
              <span>Exit</span>
            </button>
          </div>
        )}

        {/* Official Corporate Brand Header */}
        <header className="shrink-0 bg-gradient-to-r from-[#0B1F3A] via-[#0F2C59] to-[#0369A1] text-white border-b border-sky-300/25">
          <div className="px-4 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <BrandSymbol />
              <div className="min-w-0">
                <div className="text-xs sm:text-sm font-bold tracking-wide text-white leading-tight truncate">
                  {notice.brandName || 'MENMEX DIGITAL SOLUTION TEAM'}
                </div>
                <p className="text-[11px] sm:text-xs text-sky-100/90 mt-0.5 leading-snug truncate">
                  {notice.brandTagline || 'Your Trusted Platform for Digital Document Services'}
                </p>
              </div>
            </div>

            <button
              type="button"
              onClick={onDismiss}
              aria-label={isPreview ? 'Exit preview' : 'Close welcome notice'}
              className="w-9 h-9 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center shrink-0 cursor-pointer transition-colors"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </header>

        {/* Scrollable Instructional Content Area */}
        <div
          ref={scrollAreaRef}
          className="flex-1 overflow-y-auto overscroll-contain px-4 sm:px-6 py-5 sm:py-6"
        >
          <div className="space-y-4 sm:space-y-5 pb-2">
            {/* Prominent Official Heading Block */}
            <div className="text-center space-y-2 pb-1">
              <p className="text-[11px] sm:text-xs font-semibold text-sky-700">
                Official Welcome &amp; Service Guide
                {typeof publishedVersion === 'number' && publishedVersion > 0 && (
                  <>
                    <span aria-hidden="true" className="mx-2 text-slate-300">·</span>
                    <span className="font-mono-nums text-slate-500">Notice {publishedVersion}</span>
                  </>
                )}
              </p>
              <h1
                id="menmex-welcome-notice-title"
                className="text-xl sm:text-2xl font-bold text-[#0B1F3A] tracking-tight text-balance leading-tight"
              >
                {notice.title}
              </h1>
              {notice.subtitle && (
                <p className="text-xs sm:text-sm text-slate-600 max-w-xl mx-auto leading-relaxed">
                  {notice.subtitle}
                </p>
              )}
            </div>

          {/* Intro Sections */}
          {introSections.map((section) => (
            <SectionCard key={section.id} section={section} />
          ))}

          {/* Step-by-Step Guide */}
          {stepSections.length > 0 && (
            <div className="space-y-3.5">
              <div className="flex items-center gap-3 pt-1">
                <h2 className="text-sm font-bold text-[#0B1F3A] tracking-tight whitespace-nowrap">
                  How to Access Our Document Services
                </h2>
                <div className="h-px flex-1 bg-sky-200/70" />
              </div>
              <div className="space-y-3.5">
                {stepSections.map((section) => (
                  <SectionCard key={section.id} section={section} />
                ))}
              </div>
            </div>
          )}

          {/* Any Additional General Sections */}
          {otherSections.length > 0 && (
            <div className="space-y-3.5">
              {otherSections.map((section) => (
                <SectionCard key={section.id} section={section} />
              ))}
            </div>
          )}

          {/* Important Notice Cards */}
          {importantSections.map((section) => (
            <SectionCard key={section.id} section={section} />
          ))}

          {/* Closing Message Cards */}
          {closingSections.map((section) => (
            <SectionCard key={section.id} section={section} />
          ))}
          </div>
        </div>

        {/* Pinned Accessible Bottom Action Bar */}
        <footer className="shrink-0 bg-white/95 backdrop-blur border-t border-sky-200/80 shadow-[0_-10px_28px_-18px_rgba(11,31,58,0.22)]">
          <div className="px-4 sm:px-6 py-3 sm:py-3.5 flex flex-col sm:flex-row items-center justify-between gap-2.5">
            <p className="text-[11px] sm:text-xs text-slate-500 text-center sm:text-left hidden sm:block">
              {isPreview
                ? 'Preview mode does not mark the live notice as dismissed.'
                : 'Read the guide above and continue when ready.'}
            </p>
            <button
              ref={continueBtnRef}
              type="button"
              onClick={onDismiss}
              className="w-full sm:w-auto min-h-[44px] sm:min-h-[46px] px-6 py-2.5 rounded-xl bg-gradient-to-r from-[#0284C7] to-[#0EA5E9] hover:from-[#0369A1] hover:to-[#0284C7] text-white text-xs sm:text-sm font-bold tracking-wide inline-flex items-center justify-center gap-2 shadow-sm transition-all cursor-pointer whitespace-nowrap"
            >
              <span>{isPreview ? `CLOSE PREVIEW (${notice.buttonText || 'GOT IT – CONTINUE'})` : (notice.buttonText || 'GOT IT – CONTINUE')}</span>
              <ArrowRight className="w-4 h-4 shrink-0" />
            </button>
          </div>
        </footer>
      </div>
    </div>
  );
};
