import React, { useState } from 'react';
import { Info, Check, ShieldCheck, X, Phone, Globe } from 'lucide-react';

interface VerifiedBadgeProps {
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  showLabel?: boolean;
  label?: string;
  className?: string;
  tooltip?: string;
}

/**
 * Authentic Blue Tick Verification Mark for Founder & Creator Profile
 */
export const VerifiedBadge: React.FC<VerifiedBadgeProps> = ({
  size = 'md',
  showLabel = false,
  label = 'Verified Creator & Founder',
  className = '',
  tooltip = 'Verified Creator & Official Founder of MenMex Digital Solution Team'
}) => {
  const sizeMap = {
    xs: { badge: 'w-3.5 h-3.5', text: 'text-[10px]' },
    sm: { badge: 'w-4 h-4', text: 'text-[11px]' },
    md: { badge: 'w-5 h-5', text: 'text-xs' },
    lg: { badge: 'w-6 h-6', text: 'text-sm' },
    xl: { badge: 'w-7 h-7', text: 'text-base' }
  };

  const currentSize = sizeMap[size] || sizeMap.md;

  const badgeIcon = (
    <span
      title={tooltip}
      className={`inline-flex items-center justify-center shrink-0 rounded-full select-none cursor-default ${currentSize.badge} ${className}`}
      aria-label="Verified Creator Blue Tick"
    >
      <svg
        viewBox="0 0 24 24"
        className="w-full h-full block"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M22.5 12c0-.98-.38-1.92-1.05-2.61.2-.55.3-1.14.3-1.74 0-2.8-2.2-5-5-5-.6 0-1.19.1-1.74.3C14.32 2.28 13.38 1.9 12.4 1.9s-1.92.38-2.61 1.05c-.55-.2-1.14-.3-1.74-.3-2.8 0-5 2.2-5 5 0 .6.1 1.19.3 1.74C2.68 10.08 2.3 11.02 2.3 12s.38 1.92 1.05 2.61c-.2.55-.3 1.14-.3 1.74 0 2.8 2.2 5 5 5 .6 0 1.19-.1 1.74-.3.69.67 1.63 1.05 2.61 1.05s1.92-.38 2.61-1.05c.55.2 1.14.3 1.74.3 2.8 0 5-2.2 5-5 0-.6-.1-1.19-.3-1.74.67-.69 1.05-1.63 1.05-2.61z"
          fill="#2563EB"
        />
        <path
          d="M10.2 16.2l-3.5-3.5 1.4-1.4 2.1 2.1 5.6-5.6 1.4 1.4-7 7z"
          fill="#FFFFFF"
        />
      </svg>
    </span>
  );

  if (!showLabel) {
    return badgeIcon;
  }

  return (
    <span
      title={tooltip}
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#EFF6FF] border border-[#38BDF8]/40 text-[#2563EB] font-semibold ${currentSize.text} select-none`}
    >
      {badgeIcon}
      <span className="tracking-tight">{label}</span>
    </span>
  );
};

interface GoogleVerifiedBadgeProps {
  businessName?: string;
  category?: string;
  verificationText?: string;
  showModalOnClick?: boolean;
  className?: string;
  compact?: boolean;
}

export const GoogleVerifiedBusinessCard: React.FC<GoogleVerifiedBadgeProps> = ({
  businessName = 'Menmex Digital team solution Network',
  category = 'Educational consultant',
  verificationText = 'You manage this Business Profile',
  showModalOnClick = true,
  className = '',
  compact = false
}) => {
  const [showModal, setShowModal] = useState(false);

  return (
    <>
      <button
        type="button"
        onClick={() => showModalOnClick && setShowModal(true)}
        className={`group inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-[#EFF6FF] hover:bg-blue-100/70 border border-[#E5E7EB] hover:border-[#38BDF8] text-[#111827] transition-colors cursor-pointer ${className}`}
        title="View official Business Profile verification record"
      >
        <VerifiedBadge size={compact ? 'sm' : 'md'} />

        <div className="flex flex-col text-left">
          <div className="flex items-center gap-1.5">
            <span className={`font-semibold text-[#111827] ${compact ? 'text-xs' : 'text-xs sm:text-sm'} tracking-tight`}>
              {verificationText}
            </span>
            <Info className="w-3.5 h-3.5 text-[#2563EB] opacity-75 group-hover:opacity-100 transition-opacity" />
          </div>
          {!compact && (
            <span className="text-[11px] text-slate-600 font-normal">
              {businessName} · {category}
            </span>
          )}
        </div>
      </button>

      {showModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-xs"
          onClick={() => setShowModal(false)}
        >
          <div
            className="bg-white text-[#111827] w-full max-w-lg rounded-2xl border border-[#E5E7EB] shadow-xl overflow-hidden p-6 space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between pb-3 border-b border-[#E5E7EB]">
              <div className="flex items-center gap-3">
                <div className="p-2 rounded-xl bg-[#EFF6FF] border border-[#38BDF8]/30">
                  <VerifiedBadge size="lg" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold text-[#111827]">Verified Business Profile</h3>
                    <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      Active
                    </span>
                  </div>
                  <p className="text-xs text-slate-600">Google Search & Business Verification</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 text-slate-500 hover:text-[#111827] rounded-lg hover:bg-slate-100 transition-colors cursor-pointer"
                aria-label="Close verification modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 rounded-xl bg-[#EFF6FF] border border-[#E5E7EB] space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-xs text-slate-500 block">Recognized Entity</span>
                  <span className="text-base font-bold text-[#111827]">{businessName}</span>
                </div>
                <VerifiedBadge size="lg" />
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-[#E5E7EB]">
                <div>
                  <span className="text-slate-500 block">Category</span>
                  <span className="text-[#2563EB] font-semibold">{category}</span>
                </div>
                <div>
                  <span className="text-slate-500 block">Status</span>
                  <span className="text-emerald-700 font-semibold inline-flex items-center gap-1">
                    <Check className="w-3.5 h-3.5" /> Managed & Verified
                  </span>
                </div>
              </div>
            </div>

            <div className="space-y-2.5 text-xs text-slate-700">
              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-[#E5E7EB]">
                <ShieldCheck className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-[#111827] block mb-0.5">Official Creator & Founder Ownership</strong>
                  This digital profile and domain (<span className="text-[#2563EB] font-mono-nums">menmexdigital.site</span>) are registered and managed by <strong>Isaiah</strong>, founder of <strong>Menmex Digital Solution Team</strong>.
                </div>
              </div>

              <div className="flex items-start gap-2.5 p-3 rounded-xl bg-white border border-[#E5E7EB]">
                <Globe className="w-4 h-4 text-[#38BDF8] shrink-0 mt-0.5" />
                <div>
                  <strong className="text-[#111827] block mb-0.5">Search & Network Identity</strong>
                  Recognized online as <span className="text-[#2563EB] font-medium">Menmex Digital Solution Team Network</span>.
                </div>
              </div>
            </div>

            <div className="pt-1 flex items-center justify-between gap-3">
              <a
                href="https://wa.me/2347053157243"
                target="_blank"
                rel="noopener noreferrer"
                className="flex-1 min-h-[44px] py-2.5 px-3 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white font-semibold text-xs flex items-center justify-center gap-1.5"
              >
                <Phone className="w-3.5 h-3.5" />
                <span>WhatsApp Support (07053157243)</span>
              </a>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="min-h-[44px] py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200 text-[#111827] text-xs font-semibold transition-colors cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
