import React, { useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import heroStudentDocsImg from '../assets/images/hero_student_documents_1797357408794.jpg';
import {
  ArrowRight,
  FileText,
  GraduationCap,
  BookOpen,
  Layers,
  Headphones,
  Phone,
  MessageCircle,
  ShieldCheck,
  ChevronRight,
  Eye
} from 'lucide-react';
import { VerifiedBadge } from '../components/VerifiedBadge.tsx';

export const HomeView: React.FC = () => {
  const { data, setActiveTab, setSelectedServiceForEnquiry, studentUser } = useApp();
  const [imgError, setImgError] = useState(false);

  const handleNavigate = (tab: string) => {
    setActiveTab(tab);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleServiceCardClick = (tab: string, serviceTitle?: string) => {
    if (serviceTitle && tab === 'consultancy') {
      setSelectedServiceForEnquiry(serviceTitle);
    }
    handleNavigate(tab);
  };

  const phone = data?.settings?.contactDetails?.phone || '07053157243';
  const whatsappNumber = (data?.settings?.contactDetails?.whatsapp || '07053157243')
    .replace(/^0/, '234')
    .replace(/[^0-9]/g, '');

  const heroImageSrc =
    !imgError && data?.settings?.hero?.heroImage
      ? data.settings.hero.heroImage
      : !imgError
        ? heroStudentDocsImg
        : '';

  const serviceCategories = [
    {
      id: 'document-services',
      title: 'Document Services',
      shortTag: 'View Categories',
      description: 'Affidavits, attestation letters, and structured online document applications.',
      icon: FileText,
      featured: true,
      onClick: () => handleServiceCardClick('document-services')
    },
    {
      id: 'admission-support',
      title: 'Admission Assistance',
      shortTag: 'Consult Advisory Desk',
      description: 'Guided support for JAMB, Direct Entry, screening, and institutional portals.',
      icon: GraduationCap,
      featured: false,
      onClick: () => handleServiceCardClick('consultancy', 'JAMB and Admission Assistance')
    },
    {
      id: 'educational-services',
      title: 'Educational Information',
      shortTag: 'Read Publications',
      description: 'Published admission announcements, examination updates, and academic guides.',
      icon: BookOpen,
      featured: false,
      onClick: () => handleServiceCardClick('education')
    },
    {
      id: 'digital-services',
      title: 'Digital & Business Services',
      shortTag: 'View Services',
      description: 'Website development, online registration, and technical advisory services.',
      icon: Layers,
      featured: false,
      onClick: () => handleServiceCardClick('services')
    }
  ];

  return (
    <div className="bg-white text-[#111827]">
      {/* 1. HERO SECTION */}
      <section className="bg-gradient-to-b from-[#EFF6FF] via-[#EFF6FF]/60 to-white border-b border-[#E5E7EB]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Hero Copy */}
            <div className="lg:col-span-6 space-y-6">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-white border border-[#E5E7EB] text-xs font-bold text-[#2563EB]">
                  <ShieldCheck className="w-4 h-4 text-[#38BDF8]" />
                  <span>MENMEX DIGITAL SOLUTION TEAM</span>
                </div>
                <div
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/95 border border-[#E5E7EB] text-xs font-normal text-[#111827]"
                  aria-label="Website visits"
                >
                  <Eye className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span className="font-mono-nums font-bold text-[#2563EB]">
                    {(data?.settings?.websiteViews ?? 1428).toLocaleString()}
                  </span>
                  <span className="text-slate-500">site visits</span>
                </div>
              </div>

              <h1 className="text-3xl sm:text-5xl font-bold text-[#111827] tracking-tight leading-[1.15] text-balance">
                Digital Document Services &amp;{' '}
                <span className="text-[#2563EB]">Advisory Support</span>
              </h1>

              <p className="text-base sm:text-lg text-slate-600 leading-relaxed max-w-xl">
                MENMEX DIGITAL SOLUTION TEAM provides online document applications, educational information, registration assistance, and business technology services through one structured portal.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => handleNavigate('student-portal')}
                  className="min-h-[48px] px-7 py-3 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
                >
                  <span>{studentUser ? 'Open Dashboard' : 'Access Client Portal'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <button
                  type="button"
                  onClick={() => handleNavigate(studentUser ? 'attestation' : 'document-services')}
                  className="min-h-[48px] px-7 py-3 rounded-xl bg-white hover:bg-[#EFF6FF] text-[#111827] border border-[#E5E7EB] hover:border-[#38BDF8] font-bold text-sm sm:text-base flex items-center justify-center transition-colors cursor-pointer"
                >
                  <span>{studentUser ? 'Parent/Guardian Attestation' : 'Browse Services'}</span>
                </button>
              </div>
            </div>

            {/* Hero Illustration */}
            <div className="lg:col-span-6 flex justify-center lg:justify-end">
              <div className="w-full max-w-lg rounded-3xl bg-[#EFF6FF] border border-[#E5E7EB] overflow-hidden p-2 sm:p-3">
                {heroImageSrc ? (
                  <img
                    src={heroImageSrc}
                    alt="MENMEX DIGITAL SOLUTION TEAM online document and advisory portal"
                    onError={() => setImgError(true)}
                    className="w-full h-auto rounded-2xl object-cover aspect-[4/3]"
                  />
                ) : (
                  <div className="aspect-[4/3] rounded-2xl bg-gradient-to-br from-[#EFF6FF] to-white flex flex-col items-center justify-center p-8 text-center">
                    <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-[#38BDF8] to-[#2563EB] flex items-center justify-center text-white mb-4">
                      <FileText className="w-8 h-8" />
                    </div>
                    <p className="text-base font-bold text-[#111827]">Online Document Processing</p>
                    <p className="text-xs text-slate-500 mt-1">Structured application, review, and PDF delivery</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. SERVICES OVERVIEW */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-14 sm:py-18">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-bold text-[#111827] tracking-tight">
              Services Overview
            </h2>
            <p className="text-sm text-slate-600 mt-1">
              Select a category below to review requirements or begin an application.
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleNavigate('services')}
            className="text-sm font-bold text-[#2563EB] hover:underline inline-flex items-center gap-1 self-start sm:self-auto cursor-pointer"
          >
            <span>View all departments</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Highlight Banner for Parent/Guardian Attestation */}
        <button
          type="button"
          onClick={() => handleNavigate('attestation')}
          className="w-full mb-6 text-left rounded-2xl bg-gradient-to-r from-[#BAE6FD] via-[#E0F2FE] to-[#EFF6FF] hover:from-[#BAE6FD] hover:to-[#DBEAFE] border-2 border-[#38BDF8] hover:border-[#2563EB] p-5 sm:p-6 flex items-center justify-between gap-4 shadow-sm transition-all cursor-pointer group"
        >
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#38BDF8] to-[#2563EB] flex items-center justify-center text-white shrink-0 shadow-xs">
              <FileText className="w-6 h-6" />
            </div>
            <div className="min-w-0">
              <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#1D4ED8]">
                <span>Online Application</span>
              </div>
              <h3 className="text-base sm:text-lg font-bold text-[#0F172A] truncate">
                Parent/Guardian Attestation Letter
              </h3>
              <p className="text-xs sm:text-sm font-normal text-[#1E293B] mt-0.5 line-clamp-1">
                Submit payment, complete the required institutional and family details, and download your approved A4 PDF letter.
              </p>
            </div>
          </div>

          <div className="w-10 h-10 rounded-full bg-white border-2 border-[#38BDF8] flex items-center justify-center text-[#2563EB] shrink-0 group-hover:translate-x-0.5 transition-transform">
            <ArrowRight className="w-5 h-5" />
          </div>
        </button>

        {/* 4 Structured Service Category Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-5">
          {serviceCategories.map((svc) => {
            const Icon = svc.icon;
            return (
              <button
                type="button"
                key={svc.id}
                onClick={svc.onClick}
                className="text-left bg-gradient-to-br from-[#BAE6FD]/90 via-[#E0F2FE] to-[#EFF6FF] hover:from-[#BAE6FD] hover:via-[#DBEAFE] hover:to-[#E0F2FE] rounded-2xl border-2 border-[#38BDF8] hover:border-[#2563EB] p-5 flex flex-col justify-between gap-5 shadow-sm transition-all cursor-pointer group"
              >
                <div className="space-y-3.5">
                  <div className="w-12 h-12 rounded-xl bg-white border-2 border-[#38BDF8]/70 flex items-center justify-center text-[#2563EB] shadow-xs">
                    <Icon className="w-6 h-6" />
                  </div>
                  <div>
                    <h3 className="text-base sm:text-lg font-bold text-[#0F172A] group-hover:text-[#1D4ED8] transition-colors">
                      {svc.title}
                    </h3>
                    <p className="text-xs sm:text-[13px] font-normal text-[#1E293B] mt-1.5 leading-relaxed">
                      {svc.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t-2 border-[#38BDF8]/40 text-xs font-bold text-[#1D4ED8]">
                  <span>{svc.shortTag}</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. CUSTOMER SUPPORT SECTION */}
      <section className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-14 sm:pb-18">
        <div className="rounded-2xl bg-[#EFF6FF] border border-[#E5E7EB] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-12 h-12 rounded-2xl bg-white border border-[#E5E7EB] flex items-center justify-center text-[#2563EB] shrink-0">
              <Headphones className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h2 className="text-lg sm:text-xl font-bold text-[#111827]">
                Client Support &amp; Enquiries
              </h2>
              <p className="text-xs sm:text-sm text-slate-600">
                Contact our support desk by telephone or WhatsApp for enquiries regarding applications, requirements, or consultancy services.
              </p>
              <div className="pt-1 flex items-center gap-2 text-xs text-slate-600">
                <span>Founder: {data?.founder?.name || 'Isaiah — MENMEX DIGITAL SOLUTION TEAM'}</span>
                <VerifiedBadge size="xs" />
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <a
              href={`tel:${phone}`}
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#38BDF8] text-[#111827] font-bold text-sm inline-flex items-center justify-center gap-2 font-mono-nums"
            >
              <Phone className="w-4 h-4 text-[#2563EB]" />
              <span>{phone}</span>
            </a>

            <a
              href={`https://wa.me/${whatsappNumber}?text=Hello%20MENMEX%20DIGITAL%20SOLUTION%2C%20I%20would%20like%20assistance%20with%20a%20service.`}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white font-bold text-sm inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Contact via WhatsApp</span>
            </a>
          </div>
        </div>
      </section>
    </div>
  );
};
