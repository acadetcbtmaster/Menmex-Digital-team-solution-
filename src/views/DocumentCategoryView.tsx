import React, { useEffect } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { DocumentServiceIcon } from '../components/DocumentServiceIcon.tsx';
import { AttestationServiceConfig } from '../types/attestation.ts';
import { ArrowLeft, ChevronRight, Clock, Lock } from 'lucide-react';

export const DocumentCategoryView: React.FC = () => {
  const {
    documentCategories,
    documentServices,
    selectedDocumentCategoryId,
    setActiveTab,
    goBack,
    refreshDocumentCatalog
  } = useApp();

  useEffect(() => {
    refreshDocumentCatalog();
  }, []);

  const category =
    documentCategories.find((c) => c.id === selectedDocumentCategoryId) ||
    documentCategories[0] || {
      id: 'cat-affidavits-attestations',
      slug: 'affidavits-attestations',
      title: 'AFFIDAVITS & ATTESTATIONS',
      description:
        'Access different affidavit and attestation services for your personal, educational and administrative needs.',
      iconName: 'FileCheck2'
    };

  const categoryServices = documentServices.filter(
    (s) => (s.categoryId || 'cat-affidavits-attestations') === category.id
  );

  const handleDocumentClick = (svc: AttestationServiceConfig) => {
    const status = svc.availabilityStatus || 'available';
    if (status !== 'available' || !svc.isActive) return;

    if (svc.slug === 'parent-guardian-attestation') {
      setActiveTab('attestation');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    // Fallback for any future admin-enabled document service
    setActiveTab('student-portal');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="bg-white text-[#111827] py-6 sm:py-10 min-h-[70vh]">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-6">
        {/* Mobile-App Style Back Bar */}
        <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
          <button
            type="button"
            onClick={() => goBack('document-services')}
            className="min-h-[44px] inline-flex items-center gap-2 text-sm font-semibold text-[#111827] hover:text-[#2563EB] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Document Services</span>
          </button>
          <span className="text-xs font-medium text-slate-500">Category</span>
        </div>

        {/* Category Header Card */}
        <div className="rounded-3xl bg-gradient-to-br from-[#EFF6FF] via-[#EFF6FF]/70 to-white border border-[#E5E7EB] p-6 sm:p-8 flex items-start gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-[#38BDF8] to-[#2563EB] text-white flex items-center justify-center shrink-0">
            <DocumentServiceIcon name={category.iconName} className="w-7 h-7" />
          </div>
          <div className="space-y-1.5">
            <h1 className="text-xl sm:text-3xl font-extrabold text-[#111827] tracking-tight">
              {category.title}
            </h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed max-w-2xl">
              {category.description}
            </p>
          </div>
        </div>

        {/* Document List */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-500 uppercase tracking-wider">
              Available & Upcoming Documents
            </h2>
            <span className="text-xs text-slate-500 font-mono-nums">
              {categoryServices.length} Services
            </span>
          </div>

          {categoryServices.length === 0 ? (
            <div className="rounded-2xl bg-[#EFF6FF]/40 border border-[#E5E7EB] p-8 text-center text-sm text-slate-600">
              No document services have been added to this category yet.
            </div>
          ) : (
            <div className="space-y-3">
              {categoryServices.map((svc) => {
                const status = svc.availabilityStatus || 'available';
                const isAvailable = status === 'available' && svc.isActive;

                if (isAvailable) {
                  return (
                    <button
                      type="button"
                      key={svc.id}
                      onClick={() => handleDocumentClick(svc)}
                      className="w-full text-left rounded-2xl bg-gradient-to-br from-[#BAE6FD]/90 via-[#E0F2FE] to-[#EFF6FF] hover:from-[#BAE6FD] hover:to-[#DBEAFE] border-2 border-[#38BDF8] hover:border-[#2563EB] p-4 sm:p-5 flex items-center justify-between gap-4 shadow-sm transition-all cursor-pointer group"
                    >
                      <div className="flex items-start sm:items-center gap-4 min-w-0">
                        <div className="w-12 h-12 rounded-2xl bg-white border-2 border-[#38BDF8]/70 text-[#2563EB] flex items-center justify-center shrink-0">
                          <DocumentServiceIcon name={svc.iconName} className="w-6 h-6" />
                        </div>
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm sm:text-base font-extrabold text-[#0F172A] group-hover:text-[#1D4ED8] transition-colors">
                              {svc.title}
                            </h3>
                            <span className="text-[11px] font-extrabold uppercase tracking-wider text-emerald-800 bg-white border border-emerald-300 px-2 py-0.5 rounded-md">
                              Available
                            </span>
                          </div>
                          <p className="text-xs sm:text-sm font-semibold text-[#1E293B] leading-relaxed line-clamp-2">
                            {svc.description}
                          </p>
                          <div className="text-xs font-extrabold text-[#1D4ED8] font-mono-nums">
                            Processing Fee: ₦{Number(svc.feeNgn || 0).toLocaleString()} · ≈ {svc.estimatedMinutes || 5} mins
                          </div>
                        </div>
                      </div>

                      <div className="w-10 h-10 rounded-full bg-white border-2 border-[#38BDF8] text-[#2563EB] flex items-center justify-center shrink-0 group-hover:bg-[#2563EB] group-hover:text-white group-hover:border-[#2563EB] transition-colors">
                        <ChevronRight className="w-5 h-5" />
                      </div>
                    </button>
                  );
                }

                const statusLabel = status === 'unavailable' ? 'Unavailable' : 'Coming Soon';

                return (
                  <div
                    key={svc.id}
                    aria-disabled="true"
                    className="w-full text-left rounded-2xl bg-[#EFF6FF]/90 border-2 border-[#BAE6FD] p-4 sm:p-5 flex items-center justify-between gap-4 opacity-90"
                  >
                    <div className="flex items-start sm:items-center gap-4 min-w-0">
                      <div className="w-12 h-12 rounded-2xl bg-white border border-[#BAE6FD] text-slate-500 flex items-center justify-center shrink-0">
                        <DocumentServiceIcon name={svc.iconName} className="w-6 h-6" />
                      </div>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-sm sm:text-base font-extrabold text-[#0F172A]">
                            {svc.title}
                          </h3>
                          <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[#1D4ED8] bg-white border border-[#BAE6FD] px-2 py-0.5 rounded-md">
                            {status === 'unavailable' ? (
                              <Lock className="w-3 h-3 text-slate-500" />
                            ) : (
                              <Clock className="w-3 h-3 text-[#2563EB]" />
                            )}
                            <span>{statusLabel}</span>
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm font-semibold text-slate-700 leading-relaxed line-clamp-2">
                          {svc.description}
                        </p>
                      </div>
                    </div>

                    <div className="w-10 h-10 rounded-full bg-white border border-[#BAE6FD] text-slate-400 flex items-center justify-center shrink-0">
                      <Lock className="w-4 h-4" />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
