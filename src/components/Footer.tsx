import React from 'react';
import { useApp } from '../context/AppContext.tsx';
import { Phone, Mail, ArrowUpRight, Lock } from 'lucide-react';
import { TicketFollowUpPort } from './TicketFollowUpPort.tsx';
import { VerifiedBadge } from './VerifiedBadge.tsx';

export const Footer: React.FC = () => {
  const { data, setActiveTab } = useApp();
  const currentYear = new Date().getFullYear();

  const handleNav = (tab: string) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const socialLinks = [
    { label: 'WhatsApp', href: data?.founder?.socialLinks?.whatsapp },
    { label: 'Facebook', href: data?.founder?.socialLinks?.facebook },
    { label: 'YouTube', href: data?.founder?.socialLinks?.youtube },
    { label: 'TikTok', href: data?.founder?.socialLinks?.tiktok }
  ].filter((item) => Boolean(item.href));

  return (
    <footer className="bg-white text-slate-600 border-t border-[#E5E7EB]">
      <TicketFollowUpPort />

      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          {/* Brand */}
          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center gap-2.5">
              {data?.settings?.logoUrl ? (
                <img
                  src={data.settings.logoUrl}
                  alt="MENMEX DIGITAL SOLUTION TEAM Logo"
                  className="h-9 w-9 rounded-xl object-contain border border-[#E5E7EB] bg-[#EFF6FF] p-1 shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#38BDF8] to-[#2563EB] flex items-center justify-center text-white font-bold text-sm shrink-0">
                  M
                </div>
              )}
              <div>
                <div className="text-sm sm:text-base font-bold text-[#111827]">
                  MENMEX DIGITAL SOLUTION TEAM
                </div>
                <div className="text-xs text-slate-500">
                  Digital Documentation &amp; Advisory Services
                </div>
              </div>
            </div>

            <p className="text-xs text-slate-600 leading-relaxed max-w-sm">
              Online document processing, educational information, registration assistance, web development, and advisory services for students, individuals, and organisations.
            </p>

            <div className="space-y-1.5 text-xs text-[#111827]">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5 font-mono-nums">
                  <Phone className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>{data?.settings?.contactDetails?.phone || '07053157243'}</span>
                </span>
                {data?.settings?.contactDetails?.email && (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="w-3.5 h-3.5 text-[#2563EB]" />
                    <span>{data.settings.contactDetails.email}</span>
                  </span>
                )}
              </div>
              {data?.settings?.contactDetails?.address && (
                <p className="text-[11px] text-slate-500">
                  {data.settings.contactDetails.address}
                </p>
              )}
            </div>
          </div>

          {/* Quick Links */}
          <div className="md:col-span-3 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#111827]">
              Quick Links
            </h3>
            <ul className="space-y-2 text-xs">
              <li>
                <button type="button" onClick={() => handleNav('document-services')} className="font-normal hover:text-[#2563EB] cursor-pointer">
                  Document Services
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('attestation')} className="font-normal hover:text-[#2563EB] cursor-pointer">
                  Parent/Guardian Attestation
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('student-portal')} className="font-normal hover:text-[#2563EB] cursor-pointer">
                  User Dashboard
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('services')} className="font-normal hover:text-[#2563EB] cursor-pointer">
                  Services
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('education')} className="font-normal hover:text-[#2563EB] cursor-pointer">
                  Educational Information
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('resources')} className="font-normal hover:text-[#2563EB] cursor-pointer">
                  FAQs &amp; Resources
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('about')} className="font-normal hover:text-[#2563EB] cursor-pointer">
                  About Us
                </button>
              </li>
              <li>
                <button type="button" onClick={() => handleNav('contact')} className="font-normal hover:text-[#2563EB] cursor-pointer">
                  Contact Us
                </button>
              </li>
            </ul>
          </div>

          {/* Contact & Channels */}
          <div className="md:col-span-4 space-y-2.5">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#111827]">
              Official Channels
            </h3>
            <div className="flex flex-wrap gap-2">
              {socialLinks.map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#EFF6FF] hover:bg-blue-100/70 text-[#2563EB] text-xs font-bold border border-[#E5E7EB] transition-colors"
                >
                  <span>{social.label}</span>
                  <ArrowUpRight className="w-3 h-3" />
                </a>
              ))}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => handleNav('about')}
                className="inline-flex items-center gap-1.5 text-xs font-normal text-slate-600 hover:text-[#2563EB] cursor-pointer"
              >
                <span>Founder: {data?.founder?.name || 'Isaiah — MENMEX DIGITAL SOLUTION TEAM'}</span>
                <VerifiedBadge size="xs" />
              </button>
            </div>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-[#E5E7EB] flex flex-col sm:flex-row items-center justify-between gap-3 text-xs text-slate-500">
          <p>© {currentYear} MENMEX DIGITAL SOLUTION TEAM. All rights reserved.</p>
          <div className="flex items-center gap-3">
            <span className="font-mono-nums text-[11px] text-slate-500">
              {(data?.settings?.websiteViews ?? 1428).toLocaleString()} site visits
            </span>
            <button
              type="button"
              onClick={() => handleNav('admin')}
              aria-label="Administrator Access"
              title="Administrator Access"
              className="p-1.5 rounded-lg text-slate-400 hover:text-[#2563EB] hover:bg-[#EFF6FF] transition-colors cursor-pointer"
            >
              <Lock className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
