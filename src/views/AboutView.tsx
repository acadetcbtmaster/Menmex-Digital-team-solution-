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
    <div className="bg-white py-10 sm:py-14 space-y-12">

      {/* 1. Header */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#EFF6FF] rounded-3xl p-7 sm:p-10 border border-sky-200/70">
          <div className="max-w-3xl space-y-3">
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-white border border-sky-200 text-xs font-semibold text-[#2563EB]">
              Corporate Overview & Identity
            </span>
            <h1 className="text-2xl sm:text-4xl font-extrabold text-[#111827] tracking-tight">
              About Menmex Digital Solution team network
            </h1>
            <p className="text-[#2563EB] text-sm sm:text-base font-medium italic">
              "{data.settings.brandSlogan}"
            </p>
            <p className="text-slate-600 text-sm leading-relaxed">
              Menmex Digital Solution team network is a multi-service digital solutions, online consultancy, and student document platform operating across technology, education, information dissemination, and business development.
            </p>
          </div>
        </div>
      </section>

      {/* 2. Vision & Mission Cards */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-white rounded-3xl border border-[#E5E7EB] p-7 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] border border-sky-200 flex items-center justify-center text-[#2563EB]">
              <Compass className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[11px] font-bold text-[#2563EB] uppercase tracking-wider">Strategic Destination</span>
              <h2 className="text-xl font-bold text-[#111827] mt-0.5">Vision Statement</h2>
            </div>
            <p className="text-slate-600 text-sm leading-relaxed">
              "To become a recognised and trusted digital solutions and information brand, empowering individuals and businesses through technology, accessible information, professional services and innovation."
            </p>
          </div>

          <div className="bg-white rounded-3xl border border-[#E5E7EB] p-7 space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-[#EFF6FF] border border-sky-200 flex items-center justify-center text-[#2563EB]">
              <Target className="w-6 h-6" />
            </div>
            <div>
              <span className="text-[11px] font-bold text-[#2563EB] uppercase tracking-wider">Purpose & Execution</span>
              <h2 className="text-xl font-bold text-[#111827] mt-0.5">Mission Statement</h2>
            </div>
            <p className="text-slate-600 text-sm leading-relaxed">
              "To simplify digital processes, provide accessible and reliable information, deliver practical technology solutions and support individuals and organisations in achieving their educational, professional and business objectives."
            </p>
          </div>
        </div>
      </section>

      {/* 3. Core Objectives */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white rounded-3xl border border-[#E5E7EB] p-7 sm:p-9 space-y-6">
          <div>
            <span className="text-xs font-semibold text-[#2563EB] uppercase tracking-wider">
              Strategic Blueprint
            </span>
            <h2 className="text-2xl font-bold text-[#111827] tracking-tight mt-1">
              Core Objectives
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1">
              The foundational targets guiding our day-to-day operations and advisory services.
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
                  businessName={data.founder.googleBusinessName || 'Menmex Digital team solution Network'}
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
                      alt={data?.founder?.name || 'Isaiah (MNX DIGITAL TEAM SOLUTIONS)'}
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
                  <span className="font-semibold text-[#111827] block">Menmex Digital team solution Network</span>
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
                          title: 'Menmex Digital Solution team network',
                          url: window.location.href,
                          text: 'Menmex Digital team solution Network - Educational consultant & Digital Services',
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
                    <span className="font-bold text-[#111827] block">MNX EduPortal & CBT Platform</span>
                    <span className="text-slate-600 text-[11px] mt-0.5 block">High-concurrency online examination and screening portal.</span>
                  </div>
                  <div className="p-4 rounded-2xl bg-[#EFF6FF] border border-sky-200/70">
                    <span className="font-bold text-[#111827] block">Educational Verification Advisory</span>
                    <span className="text-slate-600 text-[11px] mt-0.5 block">Nationwide guidance on JAMB CAPS, Post-UTME, and attestation letters.</span>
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
          <span className="text-xs font-semibold text-[#2563EB] uppercase tracking-wider">
            Who We Serve
          </span>
          <h2 className="text-2xl font-bold text-[#111827] tracking-tight">
            Target Audience & Client Communities
          </h2>
          <p className="text-sm text-slate-600">
            Tailored digital frameworks addressing the distinct requirements of each audience segment.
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

      {/* 6. Core Brand Values */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#EFF6FF] rounded-3xl p-7 sm:p-10 border border-sky-200/70">
          <div className="max-w-2xl mb-8 space-y-1">
            <span className="text-xs font-semibold text-[#2563EB] uppercase tracking-wider block">
              Ethical Standards
            </span>
            <h2 className="text-2xl font-bold text-[#111827] tracking-tight">
              6 Core Brand Values
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Upholding excellence, transparency, and dependable execution in every digital encounter.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {[
              { title: '1. Professionalism', desc: 'Maintaining professional standards in service delivery.' },
              { title: '2. Integrity', desc: 'Promoting honesty, transparency and responsible communication.' },
              { title: '3. Reliability', desc: 'Providing dependable information and services.' },
              { title: '4. Innovation', desc: 'Embracing technology and improved digital processes.' },
              { title: '5. Accessibility', desc: 'Making digital services and information easier to access.' },
              { title: '6. Excellence', desc: 'Maintaining quality in every area of operation.' },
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
