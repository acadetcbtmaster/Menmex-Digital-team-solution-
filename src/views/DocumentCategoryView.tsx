import React, { useEffect, useMemo, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { DocumentServiceIcon } from '../components/DocumentServiceIcon.tsx';
import { AttestationServiceConfig } from '../types/attestation.ts';
import type { AffidavitServiceRecord, FulfilmentMethod } from '../types/affidavit.ts';
import { ArrowLeft, ArrowRight, ChevronRight, Clock, Loader2, Lock, Search } from 'lucide-react';

function getFulfilmentLabel(method?: FulfilmentMethod): string {
  switch (method) {
    case 'automatic_pdf':
      return 'Automated A4 PDF';
    case 'digital_product':
      return 'Digital PIN / Delivery';
    case 'external_service':
      return 'Assisted External Portal';
    case 'admin_processing':
    default:
      return 'Admin Verification';
  }
}

export const DocumentCategoryView: React.FC = () => {
  const {
    documentCategories,
    documentServices,
    selectedDocumentCategoryId,
    setSelectedAffidavitIdOrSlug,
    setActiveTab,
    goBack,
    refreshDocumentCatalog
  } = useApp();

  const [dynamicServices, setDynamicServices] = useState<AffidavitServiceRecord[]>([]);
  const [loadingDynamic, setLoadingDynamic] = useState<boolean>(false);
  const [serviceSearch, setServiceSearch] = useState<string>('');
  const [serviceGroupFilter, setServiceGroupFilter] = useState<string>('All');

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

  useEffect(() => {
    refreshDocumentCatalog();
  }, []);

  useEffect(() => {
    setLoadingDynamic(true);
    setServiceGroupFilter('All');
    setServiceSearch('');
    fetch(`/api/affidavits/services?categoryId=${encodeURIComponent(category.id)}`)
      .then((res) => res.json())
      .then((json) => {
        if (json.success && Array.isArray(json.services)) {
          setDynamicServices(json.services);
        } else {
          setDynamicServices([]);
        }
      })
      .catch(() => setDynamicServices([]))
      .finally(() => setLoadingDynamic(false));
  }, [category.id]);

  const dynamicSlugs = useMemo(() => new Set(dynamicServices.map((s) => s.slug.toLowerCase())), [dynamicServices]);

  // Preserve Parent/Guardian Attestation & any genuinely non-dynamic catalog stubs
  const categoryServices = useMemo(() => {
    return documentServices.filter(
      (s) =>
        (s.categoryId || 'cat-affidavits-attestations') === category.id &&
        !dynamicSlugs.has(s.slug.toLowerCase())
    );
  }, [documentServices, category.id, dynamicSlugs]);

  const categoryGroups = useMemo(() => {
    const groups = Array.from(new Set(dynamicServices.map((s) => s.categoryGroup))).filter(Boolean);
    return ['All', ...groups];
  }, [dynamicServices]);

  const filteredDynamicServices = useMemo(() => {
    const q = serviceSearch.trim().toLowerCase();
    return dynamicServices.filter((svc) => {
      const matchGroup = serviceGroupFilter === 'All' || svc.categoryGroup === serviceGroupFilter;
      const matchQuery =
        !q ||
        svc.title.toLowerCase().includes(q) ||
        svc.description.toLowerCase().includes(q) ||
        svc.categoryGroup.toLowerCase().includes(q) ||
        String(svc.numberOrder) === q;
      return matchGroup && matchQuery;
    });
  }, [dynamicServices, serviceSearch, serviceGroupFilter]);

  const handleDocumentClick = (svc: AttestationServiceConfig) => {
    const status = svc.availabilityStatus || 'available';
    if (status !== 'available' || !svc.isActive) return;

    if (svc.slug === 'parent-guardian-attestation') {
      setActiveTab('attestation');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }

    setActiveTab('student-portal');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleDynamicServiceClick = (svc: AffidavitServiceRecord) => {
    setSelectedAffidavitIdOrSlug(svc.id);
    setActiveTab('affidavit-services');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const totalServicesCount = categoryServices.length + dynamicServices.length;

  return (
    <div className="bg-white text-[#111827] py-6 sm:py-10 min-h-[70vh]">
      <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-6">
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
          <span className="text-xs font-mono-nums font-semibold text-[#2563EB]">
            {totalServicesCount} Total Services
          </span>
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

        {/* Core Attestation & Special Catalog Services */}
        {categoryServices.length > 0 && (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-500 uppercase tracking-wider">
                Featured Document Services
              </h2>
              <span className="text-xs text-slate-500 font-mono-nums">
                {categoryServices.length} {categoryServices.length === 1 ? 'Service' : 'Services'}
              </span>
            </div>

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
          </div>
        )}

        {/* Dynamic Document, Affidavit & Digital Services Section */}
        <div className="pt-4 border-t border-[#E5E7EB] space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <h2 className="text-sm sm:text-base font-extrabold text-[#111827] uppercase tracking-wider">
                Available Application Services ({dynamicServices.length})
              </h2>
              <p className="text-xs text-slate-600">
                Select any service below to complete your tailored application form with saved profile reuse.
              </p>
            </div>
            <span className="text-xs font-mono-nums font-bold text-[#2563EB]">
              Showing {filteredDynamicServices.length} of {dynamicServices.length}
            </span>
          </div>

          {dynamicServices.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-8 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="search"
                  value={serviceSearch}
                  onChange={(e) => setServiceSearch(e.target.value)}
                  placeholder="Search services in this category..."
                  className="w-full min-h-[46px] pl-10 pr-4 py-2.5 text-sm bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden text-[#111827]"
                />
              </div>
              <div className="md:col-span-4">
                <select
                  value={serviceGroupFilter}
                  onChange={(e) => setServiceGroupFilter(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 py-2.5 text-sm bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:border-[#2563EB] focus:outline-hidden text-[#111827]"
                >
                  {categoryGroups.map((grp) => (
                    <option key={grp} value={grp}>
                      {grp === 'All' ? 'All Sub-Groups' : grp}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          {loadingDynamic ? (
            <div className="py-10 text-center text-sm text-slate-500 flex items-center justify-center gap-2">
              <Loader2 className="w-5 h-5 animate-spin text-[#2563EB]" />
              <span>Loading services in {category.title}...</span>
            </div>
          ) : filteredDynamicServices.length === 0 ? (
            categoryServices.length === 0 ? (
              <div className="rounded-2xl bg-[#EFF6FF]/40 border border-[#E5E7EB] p-6 text-center text-xs text-slate-600">
                {dynamicServices.length === 0
                  ? 'No ready application services are currently published inside this category.'
                  : `No matching service found. Clear your search filter to see all ${dynamicServices.length} services.`}
              </div>
            ) : null
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5 sm:gap-4">
              {filteredDynamicServices.map((svc) => (
                <button
                  type="button"
                  key={svc.id}
                  onClick={() => handleDynamicServiceClick(svc)}
                  className="w-full text-left rounded-2xl bg-gradient-to-br from-[#BAE6FD]/85 via-[#E0F2FE] to-[#EFF6FF] hover:from-[#BAE6FD] hover:to-[#DBEAFE] border-2 border-[#38BDF8] hover:border-[#2563EB] p-4 sm:p-5 flex flex-col justify-between gap-3.5 shadow-sm transition-all cursor-pointer group"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-[#38BDF8] to-[#2563EB] text-white font-mono-nums text-xs font-extrabold flex items-center justify-center shrink-0 shadow-xs">
                      {String(svc.numberOrder).padStart(2, '0')}
                    </div>
                    <div className="min-w-0 space-y-1 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-[10px] font-extrabold uppercase tracking-wider text-[#1D4ED8] block">
                          {svc.categoryGroup || category.title}
                        </span>
                        <span className="text-[11px] font-mono-nums font-extrabold text-[#1D4ED8] bg-white border border-sky-200 px-2 py-0.5 rounded-md">
                          {svc.paymentRequired && svc.feeNgn > 0
                            ? `₦${Number(svc.feeNgn).toLocaleString()}`
                            : 'Free'}
                        </span>
                      </div>
                      <h3 className="text-sm sm:text-base font-extrabold text-[#0F172A] group-hover:text-[#1D4ED8] leading-snug">
                        {svc.title}
                      </h3>
                      <p className="text-xs font-semibold text-[#1E293B] leading-relaxed line-clamp-2">
                        {svc.description}
                      </p>
                    </div>
                  </div>

                  <div className="pt-2.5 border-t border-sky-300/70 flex items-center justify-between text-xs gap-2">
                    <span className="text-[#1E293B] font-semibold truncate">
                      {getFulfilmentLabel(svc.fulfilmentMethod)} · {(svc.fields || []).length} Qs
                    </span>
                    <span className="inline-flex items-center gap-1 font-extrabold text-[#1D4ED8] shrink-0">
                      <span>Apply</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
