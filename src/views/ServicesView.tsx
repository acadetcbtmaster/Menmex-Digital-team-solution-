import React from 'react';
import { useApp } from '../context/AppContext.tsx';
import {
  CheckCircle2,
  ArrowRight,
  HelpCircle,
  GraduationCap,
  FileCheck,
  Code,
  Share2,
  TrendingUp,
  Cpu,
  Briefcase,
  Users,
  FileText,
} from 'lucide-react';

export const ServicesView: React.FC = () => {
  const { data, setActiveTab, setSelectedServiceForEnquiry } = useApp();

  const handleEnquireService = (categoryName: string) => {
    setSelectedServiceForEnquiry(categoryName);
    setActiveTab('consultancy');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const getIcon = (name: string) => {
    switch (name) {
      case 'HelpCircle': return <HelpCircle className="w-5 h-5 text-[#2563EB]" />;
      case 'GraduationCap': return <GraduationCap className="w-5 h-5 text-[#2563EB]" />;
      case 'FileCheck': return <FileCheck className="w-5 h-5 text-[#2563EB]" />;
      case 'Code': return <Code className="w-5 h-5 text-[#2563EB]" />;
      case 'Share2': return <Share2 className="w-5 h-5 text-[#2563EB]" />;
      case 'TrendingUp': return <TrendingUp className="w-5 h-5 text-[#2563EB]" />;
      case 'Cpu': return <Cpu className="w-5 h-5 text-[#2563EB]" />;
      case 'Briefcase': return <Briefcase className="w-5 h-5 text-[#2563EB]" />;
      default: return <HelpCircle className="w-5 h-5 text-[#2563EB]" />;
    }
  };

  return (
    <div className="bg-white py-10 sm:py-14 space-y-12">

      {/* Header */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#EFF6FF] rounded-3xl p-7 sm:p-10 border border-sky-200/70">
          <div className="max-w-3xl space-y-3">
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-white border border-sky-200 text-xs font-bold text-[#2563EB]">
              Service Departments
            </span>
            <h1 className="text-2xl sm:text-4xl font-bold text-[#111827] tracking-tight">
              Services &amp; Departments
            </h1>
            <p className="text-slate-600 text-sm sm:text-base leading-relaxed">
              MENMEX DIGITAL SOLUTION TEAM delivers online document processing, admission support, web development, and advisory services through structured departments.
            </p>
          </div>
        </div>
      </section>

      {/* Document Services Category Card */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => {
            setActiveTab('document-services');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="w-full text-left bg-gradient-to-br from-[#BAE6FD]/90 via-[#E0F2FE] to-[#EFF6FF] hover:from-[#BAE6FD] hover:to-[#DBEAFE] rounded-3xl border-2 border-[#38BDF8] hover:border-[#2563EB] p-6 sm:p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-6 shadow-sm transition-all cursor-pointer group"
        >
          <div className="flex items-start gap-4 max-w-2xl">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#38BDF8] to-[#2563EB] flex items-center justify-center text-white shrink-0 shadow-xs">
              <FileText className="w-7 h-7" />
            </div>
            <div className="space-y-1.5">
              <span className="text-xs font-extrabold text-[#1D4ED8] uppercase tracking-wider block">
                Service Category
              </span>
              <h2 className="text-xl sm:text-2xl font-extrabold text-[#0F172A] group-hover:text-[#1D4ED8] transition-colors">
                Document Services
              </h2>
              <p className="text-xs sm:text-sm font-normal text-[#1E293B] leading-relaxed">
                Access affidavits, Parent/Guardian Attestation letters, and other available document application categories.
              </p>
            </div>
          </div>
          <div className="inline-flex items-center gap-2 px-5 py-3 bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white font-extrabold text-xs sm:text-sm rounded-xl shrink-0 self-start sm:self-center shadow-xs">
            <span>Open Document Services</span>
            <ArrowRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
          </div>
        </button>
      </section>

      {/* Services List Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="space-y-6">
          {data.services.map((service) => (
            <div
              key={service.id}
              id={`dept-${service.departmentCode.toLowerCase()}`}
              className="bg-gradient-to-br from-[#BAE6FD]/85 via-[#E0F2FE] to-[#EFF6FF] rounded-3xl border-2 border-[#38BDF8] hover:border-[#2563EB] p-6 sm:p-8 shadow-sm transition-colors"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">

                {/* Department Info */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-white border-2 border-[#38BDF8]/70 flex items-center justify-center shrink-0 shadow-xs">
                      {getIcon(service.iconName)}
                    </div>
                    <div>
                      <span className="font-mono text-xs font-extrabold text-[#1D4ED8] block">
                        Department {service.departmentCode}
                      </span>
                      <h2 className="text-lg sm:text-xl font-extrabold text-[#0F172A] leading-tight">
                        {service.title}
                      </h2>
                    </div>
                  </div>

                  <p className="text-xs font-bold text-[#1D4ED8] italic">
                    "{service.tagline}"
                  </p>

                  <p className="text-xs sm:text-sm font-semibold text-[#1E293B] leading-relaxed">
                    {service.description}
                  </p>

                  {/* Target Clients */}
                  <div className="pt-1">
                    <span className="text-[11px] font-bold text-[#0F172A] uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                      <Users className="w-3.5 h-3.5 text-[#1D4ED8]" />
                      <span>Who This Service Is For</span>
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {service.targetClients.map((client, idx) => (
                        <span key={idx} className="text-xs font-bold text-[#0F172A] bg-white border border-[#38BDF8]/60 px-2.5 py-0.5 rounded-lg">
                          {client}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="pt-1">
                    <button
                      onClick={() => handleEnquireService(service.categoryName)}
                      className="px-5 py-2.5 bg-gradient-to-r from-[#38BDF8] to-[#2563EB] hover:opacity-95 text-white font-extrabold text-xs rounded-xl transition-opacity flex items-center gap-2 cursor-pointer shadow-xs"
                    >
                      <span>Request This Service</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Service Deliverables Checklist */}
                <div className="lg:col-span-7 bg-white/90 rounded-2xl p-6 border-2 border-[#BAE6FD] space-y-3">
                  <span className="text-xs font-extrabold text-[#0F172A] uppercase tracking-wider block">
                    Scope of Deliverables & Assistance
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {service.features.map((feat, fIdx) => (
                      <div key={fIdx} className="flex items-start gap-2.5 text-xs font-semibold text-slate-800 leading-relaxed">
                        <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5" />
                        <span>{feat}</span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 pt-3 border-t border-sky-200/80 flex items-center justify-between text-[11px] text-slate-600 font-normal">
                    <span>Direct Advisory Support Available</span>
                    <span className="font-bold text-emerald-700">Available</span>
                  </div>
                </div>

              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Bottom Action */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <div className="bg-[#EFF6FF] rounded-3xl p-8 border border-sky-200/70 max-w-3xl mx-auto space-y-3">
          <h3 className="text-lg sm:text-xl font-bold text-[#111827]">
            Require Multiple Services or a Custom Scope?
          </h3>
          <p className="text-xs sm:text-sm text-slate-600">
            Submit a single enquiry describing your requirements, and our team will outline the appropriate process, fees, and timeline.
          </p>
          <div className="pt-2">
            <button
              onClick={() => {
                setActiveTab('consultancy');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="px-6 py-2.5 bg-gradient-to-r from-[#38BDF8] to-[#2563EB] hover:opacity-95 text-white font-bold text-xs sm:text-sm rounded-xl transition-opacity cursor-pointer"
            >
              Submit a Service Enquiry
            </button>
          </div>
        </div>
      </section>

    </div>
  );
};
