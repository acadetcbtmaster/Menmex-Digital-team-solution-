import React, { useEffect } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { DocumentServiceIcon } from '../components/DocumentServiceIcon.tsx';
import { ArrowLeft, ChevronRight, FileText } from 'lucide-react';

export const DocumentServicesView: React.FC = () => {
  const {
    documentCategories,
    documentServices,
    setSelectedDocumentCategoryId,
    setActiveTab,
    goBack,
    refreshDocumentCatalog
  } = useApp();

  useEffect(() => {
    refreshDocumentCatalog();
  }, []);

  const handleOpenCategory = (categoryId: string) => {
    setSelectedDocumentCategoryId(categoryId);
    setActiveTab('document-category');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="bg-white text-[#111827] py-6 sm:py-10 min-h-[70vh]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-6 sm:space-y-8">
        {/* Mobile-App Style Back Navigation Bar */}
        <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
          <button
            type="button"
            onClick={() => goBack('services')}
            className="min-h-[44px] inline-flex items-center gap-2 text-sm font-semibold text-[#111827] hover:text-[#2563EB] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back</span>
          </button>
          <span className="text-xs font-medium text-slate-500">MenMex Portal</span>
        </div>

        {/* Page Title & Subtitle */}
        <div className="rounded-3xl bg-gradient-to-br from-[#EFF6FF] via-[#EFF6FF]/70 to-white border border-[#E5E7EB] p-6 sm:p-8 space-y-2.5">
          <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-[#38BDF8] to-[#2563EB] text-white flex items-center justify-center mb-3">
            <FileText className="w-6 h-6" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-[#111827] tracking-tight">
            DOCUMENT SERVICES
          </h1>
          <p className="text-sm sm:text-base text-slate-600 max-w-2xl leading-relaxed">
            Explore and access the documents you need, all in one place.
          </p>
        </div>

        {/* Modular Document Categories & Dedicated Affidavit Services Grid */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-500 uppercase tracking-wider">
              Document Categories & Services
            </h2>
            <span className="text-xs font-medium text-slate-500 font-mono-nums">
              {documentCategories.length + 1} Active Modules
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-5">
            {/* Dedicated AFFIDAVIT SERVICES Card (37 Affidavit Types) */}
            <button
              type="button"
              onClick={() => {
                setActiveTab('affidavit-services');
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
              className="w-full text-left rounded-3xl bg-gradient-to-br from-[#BAE6FD]/90 via-[#E0F2FE] to-[#EFF6FF] hover:from-[#BAE6FD] hover:to-[#DBEAFE] border-2 border-[#38BDF8] hover:border-[#2563EB] p-6 flex flex-col justify-between gap-5 shadow-sm transition-all cursor-pointer group"
            >
              <div className="flex items-start gap-4">
                <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#38BDF8] to-[#2563EB] flex items-center justify-center text-white shrink-0 shadow-xs">
                  <DocumentServiceIcon name="Scale" className="w-7 h-7" />
                </div>
                <div className="space-y-1.5 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-base sm:text-lg font-extrabold text-[#0F172A] group-hover:text-[#1D4ED8] transition-colors">
                      AFFIDAVIT SERVICES
                    </h3>
                    <span className="text-[10px] font-extrabold uppercase tracking-wider text-emerald-800 bg-white border border-emerald-300 px-2 py-0.5 rounded-md">
                      37 Types
                    </span>
                  </div>
                  <p className="text-xs sm:text-sm font-semibold text-[#1E293B] leading-relaxed">
                    Browse all 37 official affidavit types, pay fee to unlock application form, reuse your customer profile, and upload supporting documents.
                  </p>
                </div>
              </div>

              <div className="pt-3.5 border-t-2 border-[#38BDF8]/40 flex items-center justify-between gap-3 text-xs">
                <span className="font-extrabold text-[#1D4ED8] font-mono-nums">
                  37 Affidavit Types Active
                </span>
                <span className="inline-flex items-center gap-1 font-extrabold text-[#1D4ED8]">
                  <span>Browse & Apply</span>
                  <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                </span>
              </div>
            </button>

            {documentCategories.map((cat) => {
              const catDocs = documentServices.filter((s) => (s.categoryId || 'cat-affidavits-attestations') === cat.id);
              const availableCount = catDocs.filter((s) => (s.availabilityStatus || 'available') === 'available').length;
              const comingSoonCount = catDocs.filter((s) => s.availabilityStatus === 'coming_soon').length;

              return (
                <button
                  type="button"
                  key={cat.id}
                  onClick={() => handleOpenCategory(cat.id)}
                  className="w-full text-left rounded-3xl bg-gradient-to-br from-[#BAE6FD]/90 via-[#E0F2FE] to-[#EFF6FF] hover:from-[#BAE6FD] hover:to-[#DBEAFE] border-2 border-[#38BDF8] hover:border-[#2563EB] p-6 flex flex-col justify-between gap-5 shadow-sm transition-all cursor-pointer group"
                >
                  <div className="flex items-start gap-4">
                    <div className="w-14 h-14 rounded-2xl bg-white border-2 border-[#38BDF8]/70 flex items-center justify-center text-[#2563EB] shrink-0 shadow-xs">
                      <DocumentServiceIcon name={cat.iconName} className="w-7 h-7" />
                    </div>
                    <div className="space-y-1.5 min-w-0 flex-1">
                      <h3 className="text-base sm:text-lg font-extrabold text-[#0F172A] group-hover:text-[#1D4ED8] transition-colors">
                        {cat.title}
                      </h3>
                      <p className="text-xs sm:text-sm font-semibold text-[#1E293B] leading-relaxed">
                        {cat.description}
                      </p>
                    </div>
                  </div>

                  <div className="pt-3.5 border-t-2 border-[#38BDF8]/40 flex items-center justify-between gap-3 text-xs">
                    <div className="flex items-center gap-2 text-[#1E293B] font-bold font-mono-nums">
                      <span className="font-extrabold text-[#1D4ED8]">
                        {availableCount} Available
                      </span>
                      {comingSoonCount > 0 && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{comingSoonCount} Coming Soon</span>
                        </>
                      )}
                    </div>
                    <span className="inline-flex items-center gap-1 font-extrabold text-[#1D4ED8]">
                      <span>Open</span>
                      <ChevronRight className="w-4 h-4 group-hover:translate-x-0.5 transition-transform" />
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
};
