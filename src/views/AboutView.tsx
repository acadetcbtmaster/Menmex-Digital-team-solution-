import React from 'react';
import { useApp } from '../context/AppContext.tsx';
import {
  Target,
  Compass,
  CheckCircle2,
  Users,
  MessageCircle,
  ExternalLink,
  Share2,
  Globe,
  Phone,
} from 'lucide-react';
import { VerifiedBadge, GoogleVerifiedBusinessCard } from '../components/VerifiedBadge.tsx';

export const AboutView: React.FC = () => {
  const { data, setActiveTab, setSelectedServiceForEnquiry } = useApp();

  const handleConsultFounder = () => {
    setSelectedServiceForEnquiry('Online Consultancy');
    setActiveTab('consultancy');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const coreObjectives = [
    'Provide accessible and reliable educational information.',
    'Simplify online registration and application processes.',
    'Deliver professional digital consultancy services.',
    'Support businesses with digital transformation.',
    'Develop functional and modern websites and online platforms.',
    'Help individuals and organisations establish a stronger digital presence.',
    'Provide timely updates, announcements and relevant information.',
    'Promote digital awareness, knowledge and opportunities.',
  ];

  const targetAudiences = [
    { title: 'Students & Prospective Applicants', desc: 'Candidates preparing for UTME, Direct Entry, Post-UTME, and attestation processing requiring verified guidance.' },
    { title: 'Educational Institutions & Academies', desc: 'Secondary schools and tutorial hubs requiring CBT platforms, school portals, and admissions communication.' },
    { title: 'Entrepreneurs & Business Owners', desc: 'Founders seeking to build professional web presence, automate online sales, and configure digital payment channels.' },
    { title: 'Startups & Growing Businesses', desc: 'Companies transitioning to modern digital infrastructure, online customer service, and cloud platforms.' },
    { title: 'Content Creators & Influencers', desc: 'Personal brands requiring structured social channel management, content scheduling, and community engagement.' },
    { title: 'Individuals Seeking Digital Guidance', desc: 'Anyone navigating technical account recovery, portal submissions, or complex internet services.' },
  ];

  return (
    <div className="bg-[#F4F6FA] dark:bg-[#080B1C] py-10 sm:py-12 space-y-8 transition-colors duration-200">
      {/* 1. Header */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white dark:bg-[#101B2B] rounded-xl p-6 sm:p-8 border border-[#E2E7EF] dark:border-[#1E2E46]">
          <div className="max-w-3xl space-y-2.5">
            <p className="text-sm font-medium text-[#4161ED] dark:text-[#7C96FA]">
              About the Organisation
            </p>
            <h1 className="text-[24px] sm:text-[28px] font-semibold text-[#172033] dark:text-[#D9E3F1] tracking-tight">
              About MENMEX DIGITAL SOLUTION TEAM
            </h1>
            <p className="text-[#4161ED] dark:text-[#7C96FA] text-[15px] font-medium">
              {data.settings.brandSlogan}
            </p>
            <p className="text-[#5B677D] dark:text-[#8FA3BF] text-[15px] leading-relaxed">
              MENMEX DIGITAL SOLUTION TEAM is a digital services, document processing, and advisory organisation serving students, individuals, educational institutions, and businesses. We combine online application workflows with direct advisory support to handle documentation, registration assistance, educational information, and web development.
            </p>
          </div>
        </div>
      </section>

      {/* 2. Vision & Mission Cards */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white dark:bg-[#101B2B] rounded-xl border border-[#E2E7EF] dark:border-[#1E2E46] p-6 sm:p-7 space-y-4">
            <div className="w-11 h-11 rounded-lg bg-[#EEF2FF] dark:bg-[#192943] flex items-center justify-center text-[#4161ED] dark:text-[#7C96FA]">
              <Compass className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div>
              <span className="text-xs font-medium text-[#4161ED] dark:text-[#7C96FA]">Direction</span>
              <h2 className="text-[20px] font-semibold text-[#172033] dark:text-[#D9E3F1] mt-0.5">Our Vision</h2>
            </div>
            <p className="text-[#5B677D] dark:text-[#8FA3BF] text-[15px] leading-relaxed">
              To be a dependable digital services and educational information organisation known for accurate documentation, clear communication, and practical technology support.
            </p>
          </div>

          <div className="bg-white dark:bg-[#101B2B] rounded-xl border border-[#E2E7EF] dark:border-[#1E2E46] p-6 sm:p-7 space-y-4">
            <div className="w-11 h-11 rounded-lg bg-[#EEF2FF] dark:bg-[#192943] flex items-center justify-center text-[#4161ED] dark:text-[#7C96FA]">
              <Target className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <div>
              <span className="text-xs font-medium text-[#4161ED] dark:text-[#7C96FA]">Purpose</span>
              <h2 className="text-[20px] font-semibold text-[#172033] dark:text-[#D9E3F1] mt-0.5">Our Mission</h2>
            </div>
            <p className="text-[#5B677D] dark:text-[#8FA3BF] text-[15px] leading-relaxed">
              To provide structured online document services, timely educational information, and practical digital solutions that help students, individuals, and organisations complete essential processes accurately.
            </p>
          </div>
        </div>
      </section>

      {/* 3. Core Objectives */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white dark:bg-[#101B2B] rounded-xl border border-[#E2E7EF] dark:border-[#1E2E46] p-6 sm:p-8 space-y-6">
          <div>
            <span className="text-xs font-bold text-[#2563EB] uppercase tracking-wider">
              What We Do
            </span>
            <h2 className="text-2xl font-bold text-[#111827] tracking-tight mt-1">
              Core Objectives
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              The operational priorities guiding our services and client support desk.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 pt-1">
            {coreObjectives.map((obj, index) => (
              <div
                key={index}
                className="flex items-start gap-3 p-3.5 rounded-2xl bg-[#EFF6FF]/60 border border-[#E5E7EB] text-xs sm:text-sm text-[#111827]"
              >
                <div className="w-6 h-6 rounded-full bg-white border border-sky-200 text-[#2563EB] flex items-center justify-center font-bold text-xs shrink-0">
                  {index + 1}
                </div>
                <span className="leading-relaxed">{obj}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. DEDICATED PROFESSIONAL FOUNDER PROFILE */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-3xl border border-sky-200 p-7 sm:p-10 space-y-8">

          <div className="border-b border-[#E5E7EB] pb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <span className="text-[#2563EB] text-xs font-semibold uppercase tracking-wider block">
                Executive Leadership & Official Entity
              </span>
              <div className="flex items-center gap-2 flex-wrap mt-1">
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#111827]">
                  Founder Profile: {data.founder.name}
                </h2>
                <VerifiedBadge size="lg" />
              </div>
              <div className="flex items-center gap-2.5 flex-wrap mt-1.5">
                <p className="text-slate-600 text-xs font-medium">
                  {data.founder.title}
                </p>
                <VerifiedBadge
                  showLabel
                  label={data.founder.badgeTitle || 'Verified Creator & Founder'}
                  size="xs"
                />
              </div>

              <div className="mt-3 flex items-center gap-2 flex-wrap">
                <GoogleVerifiedBusinessCard
                  businessName={data.founder.googleBusinessName || 'MENMEX DIGITAL SOLUTION TEAM'}
                  category={data.founder.googleBusinessCategory || 'Educational consultant'}
                  verificationText={data.founder.googleVerificationText || 'You manage this Business Profile'}
                />
              </div>
            </div>

            <button
              onClick={handleConsultFounder}
              className="px-5 py-2.5 bg-gradient-to-r from-[#38BDF8] to-[#2563EB] hover:opacity-95 text-white font-semibold text-xs sm:text-sm rounded-xl transition-opacity self-start sm:self-auto cursor-pointer shrink-0"
            >
              Consult With Isaiah
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

            {/* Founder Image & Official Handles */}
            <div className="lg:col-span-4 space-y-5">
              <div className="relative mx-auto max-w-xs">
                {data?.founder?.founderImage ? (
                  <div className="relative">
                    <img
                      src={data.founder.founderImage}
                      alt={data?.founder?.name || 'Isaiah — MENMEX DIGITAL SOLUTION TEAM'}
                      className="w-full aspect-square rounded-2xl object-cover border-2 border-[#38BDF8]"
                      referrerPolicy="no-referrer"
                    />
                    <div
                      title="Verified Creator & Official Founder"
                      className="absolute -bottom-2.5 -right-2.5 bg-white rounded-full p-1.5 border-2 border-[#38BDF8] flex items-center justify-center"
                    >
                      <VerifiedBadge size="lg" />
                    </div>
                  </div>
                ) : (
                  <div className="w-full aspect-square rounded-2xl bg-[#EFF6FF] border border-sky-200 flex flex-col items-center justify-center p-6 text-center space-y-3 relative">
                    <div className="relative">
                      <div className="w-20 h-20 rounded-full bg-white border-2 border-[#38BDF8] flex items-center justify-center text-[#2563EB] text-3xl font-black tracking-tight">
                        IM
                      </div>
                      <div className="absolute -bottom-1.5 -right-1.5 bg-white rounded-full p-1 border border-[#38BDF8]">
                        <VerifiedBadge size="md" />
                      </div>
                    </div>
                    <div>
                      <div className="flex items-center justify-center gap-1.5">
                        <span className="font-bold text-[#111827] text-base block">{data.founder.name}</span>
                        <VerifiedBadge size="sm" />
                      </div>
                      <span className="text-xs text-slate-600 font-medium block mt-0.5">{data.founder.title}</span>
                    </div>
                    <span className="text-[11px] text-[#2563EB] bg-white px-3 py-1 rounded-full border border-sky-200 font-semibold inline-flex items-center gap-1.5">
                      <VerifiedBadge size="xs" />
                      <span>Verified Creator Profile</span>
                    </span>
                  </div>
                )}
                <div className="mt-3.5 text-center">
                  <div className="flex items-center justify-center gap-1.5">
                    <span className="text-xs font-bold text-[#111827] block">{data.founder.name}</span>
                    <VerifiedBadge size="sm" />
                  </div>
                  <span className="text-[11px] text-slate-500 block mt-0.5">{data.founder.title}</span>
                </div>
              </div>

              {/* Google Verified Business Quick Action Row */}
              <div className="bg-[#EFF6FF] rounded-2xl p-4 border border-sky-200 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5">
                    <VerifiedBadge size="xs" />
                    <span className="text-xs font-bold text-[#111827]">
                      Google Business Profile
                    </span>
                  </div>
                  <span className="text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                    Verified
                  </span>
                </div>

                <div className="text-xs text-slate-600">
                  <span className="font-bold text-[#111827] block">MENMEX DIGITAL SOLUTION TEAM</span>
                  <span>Educational consultant · Managed by Isaiah</span>
                </div>

                <div className="grid grid-cols-4 gap-1.5 pt-1 text-center">
                  <a
                    href="tel:07053157243"
                    className="p-2 rounded-xl bg-white hover:border-[#38BDF8] border border-[#E5E7EB] text-slate-700 hover:text-[#2563EB] flex flex-col items-center justify-center gap-1 transition-colors"
                    title="Call 07053157243"
                  >
                    <Phone className="w-4 h-4 text-[#2563EB]" />
                    <span className="text-[10px] font-medium">Call</span>
                  </a>

                  <a
                    href="https://wa.me/2347053157243"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="p-2 rounded-xl bg-white hover:border-emerald-300 border border-[#E5E7EB] text-slate-700 hover:text-emerald-700 flex flex-col items-center justify-center gap-1 transition-colors"
                    title="WhatsApp Desk"
                  >
                    <MessageCircle className="w-4 h-4 text-emerald-600" />
                    <span className="text-[10px] font-medium">WhatsApp</span>
                  </a>

                  <button
                    onClick={() => {
                      if (navigator.share) {
                        navigator.share({
                          title: 'MENMEX DIGITAL SOLUTION TEAM',
                          url: window.location.href,
                          text: 'MENMEX DIGITAL SOLUTION TEAM — Document Services, Educational Information & Digital Advisory',
                        }).catch(() => {});
                      } else {
                        navigator.clipboard.writeText(window.location.href);
                      }
                    }}
                    className="p-2 rounded-xl bg-white hover:border-[#38BDF8] border border-[#E5E7EB] text-slate-700 hover:text-[#2563EB] flex flex-col items-center justify-center gap-1 transition-colors cursor-pointer"
                    title="Share Profile"
                  >
                    <Share2 className="w-4 h-4 text-[#2563EB]" />
                    <span className="text-[10px] font-medium">Share</span>
                  </button>

                  <a
                    href="#top"
                    className="p-2 rounded-xl bg-white hover:border-[#38BDF8] border border-[#E5E7EB] text-slate-700 hover:text-[#2563EB] flex flex-col items-center justify-center gap-1 transition-colors"
                    title="Official Website"
                  >
                    <Globe className="w-4 h-4 text-[#2563EB]" />
                    <span className="text-[10px] font-medium">Website</span>
                  </a>
                </div>
              </div>

              {/* Verified Social Channels */}
              <div className="bg-[#EFF6FF]/60 rounded-2xl p-4 border border-[#E5E7EB] space-y-2.5">
                <span className="text-[11px] font-bold text-[#2563EB] uppercase tracking-wider block">
                  Connect Directly
                </span>
                <div className="space-y-2 text-xs">
                  <a
                    href={data.founder.socialLinks.whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#38BDF8] text-[#111827] transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <MessageCircle className="w-3.5 h-3.5 text-emerald-600" />
                      <span>WhatsApp (07053157243)</span>
                    </span>
                    <ExternalLink className="w-3 h-3 text-slate-400" />
                  </a>
                  <a
                    href={data.founder.socialLinks.facebook}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#38BDF8] text-[#111827] transition-colors"
                  >
                    <span>Facebook (@menmex)</span>
                    <ExternalLink className="w-3 h-3 text-slate-400" />
                  </a>
                  <a
                    href={data.founder.socialLinks.youtube}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#38BDF8] text-[#111827] transition-colors"
                  >
                    <span>YouTube (@menmex001)</span>
                    <ExternalLink className="w-3 h-3 text-slate-400" />
                  </a>
                  <a
                    href={data.founder.socialLinks.tiktok}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#38BDF8] text-[#111827] transition-colors"
                  >
                    <span>TikTok (@menmex01)</span>
                    <ExternalLink className="w-3 h-3 text-slate-400" />
                  </a>
                </div>
              </div>
            </div>

            {/* Founder Biography & Experience */}
            <div className="lg:col-span-8 space-y-6">
              <div className="space-y-2.5">
                <h3 className="text-lg font-bold text-[#111827] border-b border-[#E5E7EB] pb-2">
                  Biography & Leadership Vision
                </h3>
                <p className="text-slate-600 text-sm leading-relaxed">
                  {data.founder.fullBiography}
                </p>
              </div>

              <div className="space-y-2.5">
                <h3 className="text-lg font-bold text-[#111827] border-b border-[#E5E7EB] pb-2">
                  Professional Background
                </h3>
                <p className="text-slate-600 text-sm leading-relaxed">
                  {data.founder.professionalBackground}
                </p>
              </div>

              <div className="space-y-3 pt-1">
                <h3 className="text-lg font-bold text-[#111827] border-b border-[#E5E7EB] pb-2">
                  Key Areas of Practical Expertise
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                  {data.founder.areasOfExpertise.map((area, idx) => (
                    <div
                      key={idx}
                      className="flex items-center gap-2.5 p-3 rounded-xl bg-[#EFF6FF]/60 border border-[#E5E7EB] text-xs text-[#111827]"
                    >
                      <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0" />
                      <span>{area}</span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="pt-4 border-t border-[#E5E7EB] space-y-3">
                <h3 className="text-xs font-bold text-[#2563EB] uppercase tracking-wider">
                  Selected Initiatives & Platforms
                </h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-4 rounded-2xl bg-[#EFF6FF] border border-sky-200/70">
                    <span className="font-bold text-[#111827] block">MENMEX EduPortal &amp; CBT Platform</span>
                    <span className="text-slate-600 text-[11px] mt-0.5 block">Online examination and institutional screening portal.</span>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#EFF6FF] border border-sky-200/70">
                    <span className="font-bold text-[#111827] block">Educational Advisory Services</span>
                    <span className="text-slate-600 text-[11px] mt-0.5 block">Guidance on JAMB CAPS, Post-UTME screening, and attestation documentation.</span>
                  </div>
                </div>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* 5. Target Audience */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="text-center max-w-2xl mx-auto mb-8 space-y-1.5">
          <span className="text-xs font-bold text-[#2563EB] uppercase tracking-wider">
            Who We Serve
          </span>
          <h2 className="text-2xl font-bold text-[#111827] tracking-tight">
            Client Groups
          </h2>
          <p className="text-sm text-slate-600">
            Our services are structured to support the practical needs of each client group.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {targetAudiences.map((aud, index) => (
            <div key={index} className="bg-white p-6 rounded-2xl border border-[#E5E7EB] space-y-2 hover:border-[#38BDF8] transition-colors">
              <div className="flex items-center gap-2">
                <Users className="w-4 h-4 text-[#2563EB]" />
                <h3 className="text-sm font-bold text-[#111827]">{aud.title}</h3>
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {aud.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 6. Commitment to Service Delivery */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white dark:bg-[#101B2B] rounded-xl p-6 sm:p-8 border border-[#E2E7EF] dark:border-[#1E2E46]">
          <div className="max-w-2xl mb-6 space-y-1">
            <span className="text-xs font-medium text-[#4161ED] dark:text-[#7C96FA] block">
              Standards of Practice
            </span>
            <h2 className="text-[20px] font-semibold text-[#172033] dark:text-[#D9E3F1] tracking-tight">
              Commitment to Service Delivery
            </h2>
            <p className="text-sm text-[#5B677D] dark:text-[#8FA3BF]">
              The principles applied to every application, enquiry, and project managed by MENMEX DIGITAL SOLUTION TEAM.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              { title: '1. Professionalism', desc: 'Maintaining professional standards in communication and service delivery.' },
              { title: '2. Integrity', desc: 'Conducting operations honestly with clear requirements and transparent fees.' },
              { title: '3. Reliability', desc: 'Providing accurate information and consistent follow-through on submitted requests.' },
              { title: '4. Practicality', desc: 'Using clear online processes that reduce unnecessary steps for applicants.' },
              { title: '5. Accessibility', desc: 'Keeping services and guidance straightforward to access on mobile and desktop devices.' },
              { title: '6. Accountability', desc: 'Assigning tracking references and maintaining proper records for every enquiry.' },
            ].map((val) => (
              <div key={val.title} className="bg-white p-5 rounded-2xl border border-[#E5E7EB]">
                <span className="font-bold text-[#111827] text-sm block">{val.title}</span>
                <p className="text-xs text-slate-600 mt-1">{val.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

    </div>
  );
};
