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
  FileText
} from 'lucide-react';

export const ServicesView: React.FC = () => {
  const { data, setActiveTab, setSelectedServiceForEnquiry } = useApp();

  const handleEnquireService = (categoryName: string) => {
    setSelectedServiceForEnquiry(categoryName);
    setActiveTab('consultancy');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const getIcon = (name: string) => {
    const cls = 'w-5 h-5 text-[#4161ED] dark:text-[#7C96FA]';
    switch (name) {
      case 'HelpCircle': return <HelpCircle className={cls} strokeWidth={1.75} />;
      case 'GraduationCap': return <GraduationCap className={cls} strokeWidth={1.75} />;
      case 'FileCheck': return <FileCheck className={cls} strokeWidth={1.75} />;
      case 'Code': return <Code className={cls} strokeWidth={1.75} />;
      case 'Share2': return <Share2 className={cls} strokeWidth={1.75} />;
      case 'TrendingUp': return <TrendingUp className={cls} strokeWidth={1.75} />;
      case 'Cpu': return <Cpu className={cls} strokeWidth={1.75} />;
      case 'Briefcase': return <Briefcase className={cls} strokeWidth={1.75} />;
      default: return <HelpCircle className={cls} strokeWidth={1.75} />;
    }
  };

  return (
    <div className="bg-[#F4F6FA] dark:bg-[#080B1C] py-10 sm:py-12 space-y-8 transition-colors duration-200">
      {/* Header */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white dark:bg-[#101B2B] rounded-xl p-6 sm:p-8 border border-[#E2E7EF] dark:border-[#1E2E46]">
          <div className="max-w-3xl space-y-2">
            <p className="text-sm font-medium text-[#4161ED] dark:text-[#7C96FA]">
              Service Departments
            </p>
            <h1 className="text-[24px] sm:text-[28px] font-semibold text-[#172033] dark:text-[#D9E3F1] tracking-tight">
              Services &amp; Departments
            </h1>
            <p className="text-[15px] text-[#5B677D] dark:text-[#8FA3BF] leading-relaxed">
              MENMEX DIGITAL SOLUTION TEAM delivers online document processing, admission support, web development, and advisory services through structured departments.
            </p>
          </div>
        </div>
      </section>

      {/* Document Services Category Banner */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={() => {
            setActiveTab('document-services');
            window.scrollTo({ top: 0, behavior: 'smooth' });
          }}
          className="w-full text-left bg-white dark:bg-[#101B2B] hover:border-[#4161ED] rounded-xl border border-[#E2E7EF] dark:border-[#1E2E46] p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5 transition-colors cursor-pointer group"
        >
          <div className="flex items-start gap-4 max-w-2xl">
            <div className="w-12 h-12 rounded-lg bg-[#4161ED] flex items-center justify-center text-white shrink-0">
              <FileText className="w-6 h-6" strokeWidth={1.75} />
            </div>
            <div className="space-y-1">
              <p className="text-xs font-medium text-[#4161ED] dark:text-[#7C96FA]">
                Service Category
              </p>
              <h2 className="text-[18px] sm:text-[20px] font-semibold text-[#172033] dark:text-[#D9E3F1] group-hover:text-[#4161ED] dark:group-hover:text-[#7C96FA] transition-colors">
                Document Services
              </h2>
              <p className="text-sm text-[#5B677D] dark:text-[#8FA3BF] leading-relaxed">
                Access affidavits, Parent/Guardian Attestation letters, and other available document application categories.
              </p>
            </div>
          </div>
          <div className="min-h-[44px] inline-flex items-center gap-2 px-5 py-2.5 bg-[#4161ED] hover:bg-[#3451D1] text-white font-medium text-sm rounded-lg shrink-0 self-start sm:self-center transition-colors">
            <span>Open Document Services</span>
            <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
          </div>
        </button>
      </section>

      {/* Services List */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="space-y-5">
          {data.services.map((service) => (
            <div
              key={service.id}
              id={`dept-${service.departmentCode.toLowerCase()}`}
              className="bg-white dark:bg-[#101B2B] rounded-xl border border-[#E2E7EF] dark:border-[#1E2E46] p-6 sm:p-7"
            >
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
                {/* Department Info */}
                <div className="lg:col-span-5 space-y-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-11 h-11 rounded-lg bg-[#EEF2FF] dark:bg-[#192943] flex items-center justify-center shrink-0">
                      {getIcon(service.iconName)}
                    </div>
                    <div>
                      <span className="text-xs font-medium text-[#4161ED] dark:text-[#7C96FA] block font-mono-nums">
                        Department {service.departmentCode}
                      </span>
                      <h2 className="text-[18px] sm:text-[20px] font-semibold text-[#172033] dark:text-[#D9E3F1] leading-tight">
                        {service.title}
                      </h2>
                    </div>
                  </div>

                  <p className="text-sm font-medium text-[#4161ED] dark:text-[#7C96FA]">
                    {service.tagline}
                  </p>

                  <p className="text-sm text-[#5B677D] dark:text-[#8FA3BF] leading-relaxed">
                    {service.description}
                  </p>

                  <div className="pt-1 space-y-1.5">
                    <span className="text-xs font-semibold text-[#172033] dark:text-[#D9E3F1] flex items-center gap-1.5">
                      <Users className="w-4 h-4 text-[#4161ED] dark:text-[#7C96FA]" strokeWidth={1.75} />
                      <span>Who This Service Is For</span>
                    </span>
                    <p className="text-xs text-[#5B677D] dark:text-[#8FA3BF]">
                      {service.targetClients.join(' · ')}
                    </p>
                  </div>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => handleEnquireService(service.categoryName)}
                      className="min-h-[42px] px-5 py-2 bg-[#4161ED] hover:bg-[#3451D1] text-white font-medium text-sm rounded-lg transition-colors inline-flex items-center gap-2 cursor-pointer"
                    >
                      <span>Request This Service</span>
                      <ArrowRight className="w-4 h-4" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>

                {/* Deliverables */}
                <div className="lg:col-span-7 bg-[#F4F6FA] dark:bg-[#0D1626] rounded-lg p-5 border border-[#E2E7EF] dark:border-[#1E2E46] space-y-3">
                  <span className="text-sm font-semibold text-[#172033] dark:text-[#D9E3F1] block">
                    Scope of Deliverables &amp; Assistance
                  </span>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    {service.features.map((feat, fIdx) => (
                      <div key={fIdx} className="flex items-start gap-2.5 text-sm text-[#172033] dark:text-[#D9E3F1] leading-relaxed">
                        <CheckCircle2 className="w-4 h-4 text-[#4161ED] dark:text-[#7C96FA] shrink-0 mt-1" strokeWidth={1.75} />
                        <span>{feat}</span>
                      </div>
                    ))}
                  </div>

                  <div className="mt-4 pt-3 border-t border-[#E2E7EF] dark:border-[#1E2E46] flex items-center justify-between text-xs text-[#5B677D] dark:text-[#8FA3BF]">
                    <span>Direct Advisory Support Available</span>
                    <span className="font-medium text-emerald-700 dark:text-emerald-400">Available</span>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Bottom Action */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 text-center">
        <div className="bg-white dark:bg-[#101B2B] rounded-xl p-8 border border-[#E2E7EF] dark:border-[#1E2E46] max-w-3xl mx-auto space-y-3">
          <h3 className="text-[18px] sm:text-[20px] font-semibold text-[#172033] dark:text-[#D9E3F1]">
            Require Multiple Services or a Custom Scope?
          </h3>
          <p className="text-sm text-[#5B677D] dark:text-[#8FA3BF]">
            Submit a single enquiry describing your requirements, and our team will outline the appropriate process, fees, and timeline.
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => {
                setActiveTab('consultancy');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="min-h-[44px] px-6 py-2.5 bg-[#4161ED] hover:bg-[#3451D1] text-white font-medium text-sm rounded-lg transition-colors cursor-pointer"
            >
              Submit a Service Enquiry
            </button>
          </div>
        </div>
      </section>
    </div>
  );
};
