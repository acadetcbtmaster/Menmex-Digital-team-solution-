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
  ChevronRight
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
      onClick: () => handleServiceCardClick('document-services')
    },
    {
      id: 'admission-support',
      title: 'Admission Assistance',
      shortTag: 'Consult Advisory Desk',
      description: 'Guided support for JAMB, Direct Entry, screening, and institutional portals.',
      icon: GraduationCap,
      onClick: () => handleServiceCardClick('consultancy', 'JAMB and Admission Assistance')
    },
    {
      id: 'educational-services',
      title: 'Educational Information',
      shortTag: 'Read Publications',
      description: 'Published admission announcements, examination updates, and academic guides.',
      icon: BookOpen,
      onClick: () => handleServiceCardClick('education')
    },
    {
      id: 'digital-services',
      title: 'Digital & Business Services',
      shortTag: 'View Services',
      description: 'Website development, online registration, and technical advisory services.',
      icon: Layers,
      onClick: () => handleServiceCardClick('services')
    }
  ];

  return (
    <div className="bg-[#F4F6FA] dark:bg-[#080B1C] text-[#172033] dark:text-[#D9E3F1] transition-colors duration-200">
      {/* 1. HERO SECTION */}
      <section className="bg-white dark:bg-[#0D1626] border-b border-[#E2E7EF] dark:border-[#1E2E46]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Hero Copy */}
            <div className="lg:col-span-6 space-y-5">
              <div className="flex flex-wrap items-center gap-2 text-sm text-[#5B677D] dark:text-[#8FA3BF]">
                <span className="font-semibold text-[#4161ED] dark:text-[#7C96FA]">
                  MENMEX DIGITAL SOLUTION TEAM
                </span>
                <span aria-hidden="true">·</span>
                <span className="font-mono-nums">
                  {(data?.settings?.websiteViews ?? 1428).toLocaleString()} site visits
                </span>
              </div>

              <h1 className="text-[28px] sm:text-4xl font-semibold text-[#172033] dark:text-[#D9E3F1] tracking-tight leading-[1.2] text-balance">
                Digital Document Services &amp; Advisory Support
              </h1>

              <p className="text-[15px] sm:text-base text-[#5B677D] dark:text-[#8FA3BF] leading-relaxed max-w-xl">
                MENMEX DIGITAL SOLUTION TEAM provides online document applications, educational information, registration assistance, and business technology services through one structured portal.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => handleNavigate('student-portal')}
                  className="min-h-[46px] px-6 py-2.5 rounded-lg bg-[#4161ED] hover:bg-[#3451D1] text-white font-medium text-[15px] flex items-center justify-center gap-2 transition-colors cursor-pointer"
                >
                  <span>{studentUser ? 'Open Dashboard' : 'Access Client Portal'}</span>
                  <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
                </button>

                <button
                  type="button"
                  onClick={() => handleNavigate(studentUser ? 'attestation' : 'document-services')}
                  className="min-h-[46px] px-6 py-2.5 rounded-lg bg-white dark:bg-[#192943] hover:bg-[#F4F6FA] dark:hover:bg-[#223557] text-[#172033] dark:text-[#D9E3F1] border border-[#DDE2E9] dark:border-[#263A59] font-medium text-[15px] flex items-center justify-center transition-colors cursor-pointer"
                >
                  <span>{studentUser ? 'Parent/Guardian Attestation' : 'Browse Services'}</span>
                </button>
              </div>
            </div>

            {/* Hero Image */}
            <div className="lg:col-span-6 flex justify-center lg:justify-end">
              <div className="w-full max-w-lg rounded-xl bg-[#F4F6FA] dark:bg-[#101B2B] border border-[#E2E7EF] dark:border-[#1E2E46] overflow-hidden p-2">
                {heroImageSrc ? (
                  <img
                    src={heroImageSrc}
                    alt="MENMEX DIGITAL SOLUTION TEAM online document and advisory portal"
                    referrerPolicy="no-referrer"
                    onError={() => setImgError(true)}
                    className="w-full h-auto rounded-lg object-cover aspect-[4/3]"
                  />
                ) : (
                  <div className="aspect-[4/3] rounded-lg bg-[#EEF2FF] dark:bg-[#192943] flex flex-col items-center justify-center p-8 text-center">
                    <div className="w-14 h-14 rounded-lg bg-[#4161ED] flex items-center justify-center text-white mb-4">
                      <FileText className="w-7 h-7" strokeWidth={1.75} />
                    </div>
                    <p className="text-base font-semibold text-[#172033] dark:text-[#D9E3F1]">Online Document Processing</p>
                    <p className="text-sm text-[#5B677D] dark:text-[#8FA3BF] mt-1">Structured application, review, and PDF delivery</p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. SERVICES OVERVIEW */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-6">
          <div>
            <h2 className="text-[20px] sm:text-2xl font-semibold text-[#172033] dark:text-[#D9E3F1] tracking-tight">
              Services Overview
            </h2>
            <p className="text-[15px] text-[#5B677D] dark:text-[#8FA3BF] mt-1">
              Select a category below to review requirements or begin an application.
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleNavigate('services')}
            className="text-sm font-medium text-[#4161ED] dark:text-[#7C96FA] hover:underline inline-flex items-center gap-1 self-start sm:self-auto cursor-pointer"
          >
            <span>View all departments</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        {/* Highlight Row for Parent/Guardian Attestation */}
        <button
          type="button"
          onClick={() => handleNavigate('attestation')}
          className="w-full mb-5 text-left rounded-xl bg-white dark:bg-[#101B2B] hover:border-[#4161ED] border border-[#E2E7EF] dark:border-[#1E2E46] p-5 sm:p-6 flex items-center justify-between gap-4 transition-colors cursor-pointer group"
        >
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-11 h-11 rounded-lg bg-[#4161ED] flex items-center justify-center text-white shrink-0">
              <FileText className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-medium text-[#4161ED] dark:text-[#7C96FA]">
                Online Application
              </p>
              <h3 className="text-base sm:text-lg font-semibold text-[#172033] dark:text-[#D9E3F1] truncate">
                Parent/Guardian Attestation Letter
              </h3>
              <p className="text-sm text-[#5B677D] dark:text-[#8FA3BF] mt-0.5 line-clamp-1">
                Submit payment, complete the required institutional and family details, and download your approved A4 PDF letter.
              </p>
            </div>
          </div>

          <div className="w-9 h-9 rounded-lg bg-[#EEF2FF] dark:bg-[#192943] flex items-center justify-center text-[#4161ED] dark:text-[#7C96FA] shrink-0 group-hover:translate-x-0.5 transition-transform">
            <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
          </div>
        </button>

        {/* 4 Structured Service Category Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {serviceCategories.map((svc) => {
            const Icon = svc.icon;
            return (
              <button
                type="button"
                key={svc.id}
                onClick={svc.onClick}
                className="text-left bg-white dark:bg-[#101B2B] hover:border-[#4161ED] rounded-xl border border-[#E2E7EF] dark:border-[#1E2E46] p-5 flex flex-col justify-between gap-5 transition-colors cursor-pointer group"
              >
                <div className="space-y-3.5">
                  <div className="w-10 h-10 rounded-lg bg-[#EEF2FF] dark:bg-[#192943] flex items-center justify-center text-[#4161ED] dark:text-[#7C96FA]">
                    <Icon className="w-5 h-5" strokeWidth={1.75} />
                  </div>
                  <div>
                    <h3 className="text-base font-semibold text-[#172033] dark:text-[#D9E3F1] group-hover:text-[#4161ED] dark:group-hover:text-[#7C96FA] transition-colors">
                      {svc.title}
                    </h3>
                    <p className="text-sm text-[#5B677D] dark:text-[#8FA3BF] mt-1.5 leading-relaxed">
                      {svc.description}
                    </p>
                  </div>
                </div>

                <div className="flex items-center justify-between pt-3 border-t border-[#E2E7EF] dark:border-[#1E2E46] text-sm font-medium text-[#4161ED] dark:text-[#7C96FA]">
                  <span>{svc.shortTag}</span>
                  <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" strokeWidth={1.75} />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. CUSTOMER SUPPORT SECTION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-14 sm:pb-16">
        <div className="rounded-xl bg-white dark:bg-[#101B2B] border border-[#E2E7EF] dark:border-[#1E2E46] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-11 h-11 rounded-lg bg-[#EEF2FF] dark:bg-[#192943] flex items-center justify-center text-[#4161ED] dark:text-[#7C96FA] shrink-0">
              <Headphones className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div className="space-y-1">
              <h2 className="text-[18px] sm:text-[20px] font-semibold text-[#172033] dark:text-[#D9E3F1]">
                Client Support &amp; Enquiries
              </h2>
              <p className="text-sm text-[#5B677D] dark:text-[#8FA3BF]">
                Contact our support desk by telephone or WhatsApp for enquiries regarding applications, requirements, or consultancy services.
              </p>
              <div className="pt-1 flex items-center gap-2 text-xs text-[#5B677D] dark:text-[#8FA3BF]">
                <span>Founder: {data?.founder?.name || 'Isaiah — MENMEX DIGITAL SOLUTION TEAM'}</span>
                <VerifiedBadge size="xs" />
              </div>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 shrink-0">
            <a
              href={`tel:${phone}`}
              className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#F4F6FA] dark:bg-[#192943] border border-[#DDE2E9] dark:border-[#263A59] hover:border-[#4161ED] text-[#172033] dark:text-[#D9E3F1] font-medium text-sm inline-flex items-center justify-center gap-2 font-mono-nums transition-colors"
            >
              <Phone className="w-4 h-4 text-[#4161ED] dark:text-[#7C96FA]" strokeWidth={1.75} />
              <span>{phone}</span>
            </a>

            <a
              href={`https://wa.me/${whatsappNumber}?text=Hello%20MENMEX%20DIGITAL%20SOLUTION%20TEAM%2C%20I%20would%20like%20assistance%20with%20a%20service.`}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-[44px] px-5 py-2.5 rounded-lg bg-[#4161ED] hover:bg-[#3451D1] text-white font-medium text-sm inline-flex items-center justify-center gap-2 transition-colors"
            >
              <MessageCircle className="w-4 h-4" strokeWidth={1.75} />
              <span>Contact via WhatsApp</span>
            </a>
          </div>
        </div>
      </section>
    </div>
  );
};
