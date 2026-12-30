import React, { useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import {
  ExternalLink,
  Download,
  FileText,
  ArrowRight,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

export const ResourcesView: React.FC = () => {
  const { setActiveTab } = useApp();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const officialPortals = [
    {
      title: 'JAMB e-Facility & CAPS Portal',
      authority: 'Joint Admissions and Matriculation Board',
      url: 'https://portal.jamb.gov.ng/efacility',
      description: 'Direct portal for admission letter printing, checking admission status, and accessing CAPS (Central Admissions Processing System).',
    },
    {
      title: 'JAMB IBASS (Interactive e-Brochure & Syllabus)',
      authority: 'JAMB Academic Directorate',
      url: 'https://ibass.jamb.gov.ng',
      description: "Official statutory database for verifying approved O'Level and UTME subject combinations across all Nigerian institutions.",
    },
    {
      title: 'Federal Scholarship Board (FSB) Portal',
      authority: 'Federal Ministry of Education',
      url: 'https://education.gov.ng/fsb',
      description: 'Official portal for Bilateral Education Agreement (BEA) overseas awards and Nigerian Federal Government undergraduate scholarships.',
    },
    {
      title: 'National Universities Commission (NUC)',
      authority: 'Federal Regulatory Agency',
      url: 'https://nuc.edu.ng',
      description: 'Accredited federal, state, and private universities directory and approved degree programme accreditation status.',
    },
    {
      title: 'National Board for Technical Education (NBTE)',
      authority: 'Technical & Vocational Education Board',
      url: 'https://nbte.gov.ng',
      description: 'Regulatory registry for accredited federal, state, and private polytechnics offering National Diploma (ND) and HND.',
    },
    {
      title: 'WAEC / NECO Result Verification Service',
      authority: 'Examination Councils of Nigeria',
      url: 'https://verify.waeconline.org.ng',
      description: 'Official verification gateways for confirmation of secondary school certificate results and direct pin services.',
    },
  ];

  const faqs = [
    {
      q: "Why is my JAMB CAPS showing 'Not Admitted' even though I scored above the departmental cut-off?",
      a: "Admission is processed in batches (Merit, Catchment, ELDS). Common reasons include pending O'Level upload verification, a subject combination mismatch on JAMB IBASS, quota limits, or delayed submission of institutional lists. MENMEX DIGITAL SOLUTION TEAM can review your CAPS status with you.",
    },
    {
      q: "Can I upload my O'Level results to JAMB CAPS by myself using a smartphone?",
      a: "No. JAMB regulations prohibit uploading O'Level certificates via personal smartphones. Uploads must be completed through an accredited JAMB CBT centre.",
    },
    {
      q: 'What is the difference between an Official Announcement and General Guidance on this website?',
      a: 'Official announcements summarise directives published by regulatory bodies such as JAMB or Federal Ministries and link to the official source. General guidance covers step-by-step advice prepared by the MENMEX DIGITAL SOLUTION TEAM advisory team.',
    },
    {
      q: 'How does the Parent/Guardian Attestation Letter service work?',
      a: 'Create or sign in to your user account, select Parent/Guardian Attestation Letter, complete payment verification, submit your institution, student, and parent or guardian details, and download your approved A4 PDF letter once processed.',
    },
    {
      q: 'What types of websites and software does MENMEX DIGITAL SOLUTION TEAM develop?',
      a: 'We build corporate websites, school portals, CBT examination platforms, online storefronts, and custom web applications tailored to organisational requirements.',
    },
  ];

  const handleDownloadChecklist = (title: string) => {
    const content = `# MENMEX DIGITAL SOLUTION TEAM - OFFICIAL CHECKLIST\n\nTitle: ${title}\nPublished by: MENMEX DIGITAL SOLUTION TEAM Educational Advisory\nDate: 2026\n\n1. Ensure NIN is correctly linked to your active mobile telephone line.\n2. Confirm exact UTME subject combinations via JAMB IBASS.\n3. Always upload verified O'Level grades at an accredited CBT centre.\n4. Monitor JAMB CAPS regularly on desktop view.\n\nNeed assistance? Contact the MENMEX DIGITAL SOLUTION TEAM support desk.`;
    const blob = new Blob([content], { type: 'text/markdown' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.md`;
    document.body.appendChild(a);
    a.click();
    setTimeout(() => a.remove(), 100);
    setTimeout(() => URL.revokeObjectURL(url), 30000);
  };

  return (
    <div className="bg-white py-10 sm:py-14 space-y-12">

      {/* Header */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#EFF6FF] rounded-3xl p-7 sm:p-10 border border-sky-200/70">
          <div className="max-w-3xl space-y-3">
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-white border border-sky-200 text-xs font-semibold text-[#2563EB]">
              Central Knowledge Hub
            </span>
            <h1 className="text-2xl sm:text-4xl font-extrabold text-[#111827] tracking-tight">
              Resources, Official Portals & Guides
            </h1>
            <p className="text-slate-600 text-sm leading-relaxed">
              Curated statutory portals, accredited verification registries, step-by-step candidate checklists, and answers to frequently asked admission and platform questions.
            </p>
          </div>
        </div>
      </section>

      {/* Official Statutory Portals Directory */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="mb-6 space-y-1">
          <span className="text-xs font-semibold text-[#2563EB] uppercase tracking-wider block">
            Accredited Institutional Gateways
          </span>
          <h2 className="text-2xl font-bold text-[#111827] tracking-tight">
            Official Regulatory Portals
          </h2>
          <p className="text-xs sm:text-sm text-slate-600">
            Direct statutory websites for candidate verification, syllabus cross-referencing, and accreditation lookups.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {officialPortals.map((portal, index) => (
            <div
              key={index}
              className="bg-white rounded-2xl border border-[#E5E7EB] p-6 flex flex-col justify-between hover:border-[#38BDF8] transition-colors"
            >
              <div className="space-y-2.5">
                <div>
                  <span className="text-[11px] font-bold text-[#2563EB] uppercase tracking-wider block">
                    {portal.authority}
                  </span>
                  <h3 className="text-base font-bold text-[#111827] mt-1">
                    {portal.title}
                  </h3>
                </div>
                <p className="text-xs text-slate-600 leading-relaxed">
                  {portal.description}
                </p>
              </div>

              <div className="pt-4 mt-4 border-t border-[#E5E7EB]">
                <a
                  href={portal.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-xs font-semibold text-[#2563EB] hover:underline inline-flex items-center gap-1.5"
                >
                  <span>Open Official Portal</span>
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Downloadable Candidate Checklists */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#EFF6FF] rounded-3xl p-7 sm:p-10 border border-sky-200/70">
          <div className="max-w-2xl mb-7 space-y-1">
            <span className="text-xs font-semibold text-[#2563EB] uppercase tracking-wider block">
              Step-by-Step Educational Checklists
            </span>
            <h2 className="text-2xl font-bold text-[#111827] tracking-tight">
              Actionable Process Guides & Documents
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Download reference checklists prepared by the MENMEX DIGITAL SOLUTION TEAM educational advisory team.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {[
              {
                title: '2026 UTME Profile Code Generation Checklist',
                desc: 'Step-by-step checklist on SMS syntax, NIN linking, and resolving return errors.',
                btn: 'Save Checklist Guide',
              },
              {
                title: 'Post-UTME Aggregate Calculation Guide',
                desc: 'Standard mathematical aggregate formulas for Federal universities (50:30:20 & 50:50).',
                btn: 'Save Aggregate Formula',
              },
              {
                title: "JAMB CAPS O'Level Upload Verification Protocol",
                desc: 'Visual verification checklist to confirm whether WAEC or NECO results are loaded on CAPS.',
                btn: 'Save Upload Checklist',
              },
            ].map((item) => (
              <div key={item.title} className="bg-white p-5 rounded-2xl border border-[#E5E7EB] flex flex-col justify-between">
                <div className="space-y-2.5">
                  <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] border border-sky-200 text-[#2563EB] flex items-center justify-center">
                    <FileText className="w-4 h-4" />
                  </div>
                  <h4 className="text-sm font-bold text-[#111827]">{item.title}</h4>
                  <p className="text-xs text-slate-600">{item.desc}</p>
                </div>
                <button
                  onClick={() => handleDownloadChecklist(item.title)}
                  className="mt-4 pt-3 border-t border-[#E5E7EB] text-xs font-semibold text-[#2563EB] hover:underline flex items-center gap-1.5 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{item.btn}</span>
                </button>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Frequently Asked Questions */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl mx-auto space-y-6">
          <div className="text-center space-y-1.5">
            <span className="text-xs font-semibold text-[#2563EB] uppercase tracking-wider">
              Common Inquiries Answered
            </span>
            <h2 className="text-2xl font-bold text-[#111827] tracking-tight">
              Frequently Asked Questions
            </h2>
            <p className="text-xs sm:text-sm text-slate-600">
              Clear, practical answers to recurrent admission, registration, and attestation questions.
            </p>
          </div>

          <div className="space-y-3 pt-2">
            {faqs.map((faq, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div
                  key={idx}
                  className="bg-white rounded-2xl border border-[#E5E7EB] overflow-hidden"
                >
                  <button
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full text-left p-4 sm:p-5 flex items-center justify-between gap-4 font-semibold text-xs sm:text-sm text-[#111827] hover:text-[#2563EB] transition-colors cursor-pointer"
                  >
                    <span>{faq.q}</span>
                    {isOpen ? (
                      <ChevronUp className="w-4 h-4 text-[#2563EB] shrink-0" />
                    ) : (
                      <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </button>
                  {isOpen && (
                    <div className="p-4 sm:p-5 pt-3 text-xs sm:text-sm text-slate-600 leading-relaxed border-t border-[#E5E7EB] bg-[#EFF6FF]/40">
                      {faq.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="pt-4 text-center">
            <p className="text-xs text-slate-500 mb-3">
              If your question is not answered above, you may submit a direct enquiry.
            </p>
            <button
              onClick={() => {
                setActiveTab('consultancy');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="px-6 py-2.5 bg-gradient-to-r from-[#38BDF8] to-[#2563EB] hover:opacity-95 text-white text-xs sm:text-sm font-bold rounded-xl transition-opacity cursor-pointer inline-flex items-center gap-2"
            >
              <span>Submit an Enquiry</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </section>

    </div>
  );
};
