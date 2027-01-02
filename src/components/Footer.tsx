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
    <footer className="bg-white dark:bg-[#0C1424] text-[#5B677D] dark:text-[#8FA3BF] border-t border-[#E2E7EF] dark:border-[#1E2E46] transition-colors duration-200">
      <TicketFollowUpPort />

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
          {/* Brand */}
          <div className="md:col-span-5 space-y-3.5">
            <div className="flex items-center gap-3">
              {data?.settings?.logoUrl ? (
                <img
                  src={data.settings.logoUrl}
                  alt="MENMEX DIGITAL SOLUTION TEAM Logo"
                  className="h-9 w-9 rounded-lg object-contain border border-[#E2E7EF] dark:border-[#1E2E46] bg-[#F4F6FA] dark:bg-[#192943] p-1 shrink-0"
                />
              ) : (
                <div className="w-9 h-9 rounded-lg bg-[#4161ED] flex items-center justify-center text-white font-semibold text-sm shrink-0">
                  M
                </div>
              )}
              <div>
                <div className="text-[15px] font-semibold text-[#172033] dark:text-[#D9E3F1]">
                  MENMEX DIGITAL SOLUTION TEAM
                </div>
                <div className="text-xs text-[#5B677D] dark:text-[#8FA3BF]">
                  Digital Documentation &amp; Advisory Services
                </div>
              </div>
            </div>

            <p className="text-sm leading-relaxed max-w-sm">
              Online document processing, educational information, registration assistance, web development, and advisory services for students, individuals, and organisations.
            </p>

            <div className="space-y-1.5 text-sm text-[#172033] dark:text-[#D9E3F1]">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5 font-mono-nums">
                  <Phone className="w-4 h-4 text-[#4161ED]" strokeWidth={1.75} />
                  <span>{data?.settings?.contactDetails?.phone || '07053157243'}</span>
                </span>
                {data?.settings?.contactDetails?.email && (
                  <span className="inline-flex items-center gap-1.5">
                    <Mail className="w-4 h-4 text-[#4161ED]" strokeWidth={1.75} />
                    <span>{data.settings.contactDetails.email}</span>
                  </span>
                )}
              </div>
              {data?.settings?.contactDetails?.address && (
                <p className="text-xs text-[#5B677D] dark:text-[#8FA3BF]">
                  {data.settings.contactDetails.address}
                </p>
              )}
            </div>
          </div>

          {/* Quick Links */}
          <div className="md:col-span-3 space-y-3">
            <h3 className="text-sm font-semibold text-[#172033] dark:text-[#D9E3F1]">
              Quick Links
            </h3>
            <ul className="space-y-2 text-sm">
              {[
                { id: 'document-services', label: 'Document Services' },
                { id: 'attestation', label: 'Parent/Guardian Attestation' },
                { id: 'student-portal', label: 'User Dashboard' },
                { id: 'services', label: 'Services' },
                { id: 'education', label: 'Educational Information' },
                { id: 'resources', label: 'FAQs & Resources' },
                { id: 'about', label: 'About Us' },
                { id: 'contact', label: 'Contact Us' }
              ].map((link) => (
                <li key={link.id}>
                  <button
                    type="button"
                    onClick={() => handleNav(link.id)}
                    className="font-normal hover:text-[#4161ED] transition-colors cursor-pointer"
                  >
                    {link.label}
                  </button>
                </li>
              ))}
            </ul>
          </div>

          {/* Official Channels */}
          <div className="md:col-span-4 space-y-3">
            <h3 className="text-sm font-semibold text-[#172033] dark:text-[#D9E3F1]">
              Official Channels
            </h3>
            <div className="flex flex-wrap gap-2">
              {socialLinks.map((social) => (
                <a
                  key={social.label}
                  href={social.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#F4F6FA] dark:bg-[#192943] hover:bg-[#EEF2FF] dark:hover:bg-[#223557] text-[#172033] dark:text-[#D9E3F1] text-sm font-medium border border-[#DDE2E9] dark:border-[#1E2E46] transition-colors"
                >
                  <span>{social.label}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 text-[#4161ED]" strokeWidth={1.75} />
                </a>
              ))}
            </div>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => handleNav('about')}
                className="inline-flex items-center gap-1.5 text-sm font-normal text-[#5B677D] dark:text-[#8FA3BF] hover:text-[#4161ED] cursor-pointer transition-colors"
              >
                <span>Founder: {data?.founder?.name || 'Isaiah — MENMEX DIGITAL SOLUTION TEAM'}</span>
                <VerifiedBadge size="xs" />
              </button>
            </div>
          </div>
        </div>

        <div className="mt-8 pt-6 border-t border-[#E2E7EF] dark:border-[#1E2E46] flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-[#5B677D] dark:text-[#8FA3BF]">
          <p>© {currentYear} MENMEX DIGITAL SOLUTION TEAM. All rights reserved.</p>
          <div className="flex items-center gap-3">
            <span className="font-mono-nums text-xs">
              {(data?.settings?.websiteViews ?? 1428).toLocaleString()} site visits
            </span>
            <button
              type="button"
              onClick={() => handleNav('admin')}
              aria-label="Administrator Access"
              title="Administrator Access"
              className="p-1.5 rounded-lg text-[#5B677D] dark:text-[#8FA3BF] hover:text-[#4161ED] hover:bg-[#F4F6FA] dark:hover:bg-[#192943] transition-colors cursor-pointer"
            >
              <Lock className="w-4 h-4" strokeWidth={1.75} />
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
