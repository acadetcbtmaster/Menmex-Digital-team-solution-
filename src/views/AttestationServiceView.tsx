import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { AttestationServiceConfig } from '../types/attestation.ts';
import {
  FileText,
  CheckCircle2,
  Clock,
  ShieldCheck,
  ArrowRight,
  ArrowLeft,
  Layers,
  Info,
  Lock
} from 'lucide-react';

export const AttestationServiceView: React.FC = () => {
  const { setActiveTab, goBack, studentUser } = useApp();
  const [service, setService] = useState<AttestationServiceConfig | null>(null);
  const [gatewayConfigured, setGatewayConfigured] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    fetch('/api/attestation/service')
      .then((res) => res.json())
      .then((json) => {
        if (json.success && json.service) {
          setService(json.service);
          setGatewayConfigured(Boolean(json.gateway?.configured));
        }
      })
      .catch((err) => console.error('Failed to load attestation service details:', err))
      .finally(() => setLoading(false));
  }, []);

  const handleApplyNow = () => {
    setActiveTab('student-portal');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const feeNgn = service?.feeNgn ?? 5000;
  const estMinutes = service?.estimatedMinutes ?? 5;

  return (
    <div className="bg-white text-[#111827] py-6 sm:py-10">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 space-y-6">
        {/* App-style Back Bar */}
        <div className="flex items-center justify-between pb-3 border-b border-[#E5E7EB]">
          <button
            type="button"
            onClick={() => goBack('document-category')}
            className="min-h-[44px] inline-flex items-center gap-2 text-sm font-semibold text-[#111827] hover:text-[#2563EB] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Affidavits & Attestations</span>
          </button>
          <span className="text-xs font-medium text-slate-500">Document Service</span>
        </div>

        {/* Service Overview Card */}
        <div className="rounded-3xl bg-white border border-[#E5E7EB] p-6 sm:p-8 text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-[#EFF6FF] flex items-center justify-center text-[#2563EB] mx-auto">
            <FileText className="w-8 h-8" />
          </div>

          <div className="space-y-2 max-w-xl mx-auto">
            <h1 className="text-2xl sm:text-3xl font-extrabold text-[#111827] tracking-tight">
              {service?.title || 'Parent/Guardian Attestation Letter'}
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              {service?.description ||
                'Apply, process and download your official Parent/Guardian Attestation Letter online for institutional clearance and verification.'}
            </p>
          </div>

          {/* Summary Breakdown Box */}
          <div className="max-w-lg mx-auto rounded-2xl border border-[#E5E7EB] bg-white divide-y divide-[#E5E7EB] text-sm">
            <div className="flex items-center justify-between px-5 py-3.5">
              <span className="inline-flex items-center gap-2.5 text-slate-600">
                <Layers className="w-4 h-4 text-[#2563EB]" />
                <span>Processing Fee</span>
              </span>
              {loading ? (
                <span className="h-5 w-20 bg-slate-100 animate-pulse rounded" />
              ) : (
                <span className="text-lg font-extrabold text-[#2563EB] font-mono-nums">
                  ₦{feeNgn.toLocaleString()}
                </span>
              )}
            </div>

            <div className="flex items-center justify-between px-5 py-3.5">
              <span className="inline-flex items-center gap-2.5 text-slate-600">
                <Clock className="w-4 h-4 text-[#2563EB]" />
                <span>Processing Time</span>
              </span>
              <span className="font-bold text-[#111827] font-mono-nums">
                ≈ {estMinutes} Minutes
              </span>
            </div>

            <div className="flex items-center justify-between px-5 py-3.5">
              <span className="inline-flex items-center gap-2.5 text-slate-600">
                <ShieldCheck className="w-4 h-4 text-[#2563EB]" />
                <span>Approval</span>
              </span>
              <span className="font-semibold text-[#111827]">
                Admin Review & Approval
              </span>
            </div>
          </div>

          {/* Apply CTA */}
          <div className="max-w-lg mx-auto space-y-2.5">
            {service && !service.isActive ? (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium">
                This service is temporarily paused by the administrator.
              </div>
            ) : (
              <button
                type="button"
                onClick={handleApplyNow}
                className="w-full min-h-[48px] py-3.5 px-6 rounded-2xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white font-bold text-sm sm:text-base flex items-center justify-center gap-2 shadow-sm hover:opacity-95 transition-opacity cursor-pointer"
              >
                <span>{studentUser ? 'Apply Now in Student Dashboard' : 'Apply Now'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            )}

            <p className="text-xs text-slate-500 inline-flex items-center justify-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-slate-400" />
              <span>
                {gatewayConfigured
                  ? 'Form unlocks automatically after verified Paystack payment'
                  : 'Payment verified securely before form submission'}
              </span>
            </p>
          </div>
        </div>

        {/* Requirements & Processing Info */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="rounded-2xl bg-[#EFF6FF] border border-[#E5E7EB] p-6 space-y-4">
            <div className="flex items-center gap-2 text-[#111827] font-bold text-base">
              <Info className="w-5 h-5 text-[#2563EB]" />
              <h2>Requirements</h2>
            </div>

            <ul className="space-y-3 text-sm text-slate-700">
              {(service?.requirements && service.requirements.length > 0
                ? service.requirements
                : [
                    'Active user account on MENMEX DIGITAL SOLUTION TEAM',
                    'Complete institutional recipient details (Institution, Designation, Address, City, State)',
                    'Student full name and official registration number',
                    'Parent or guardian details and residential address',
                    'Completed payment verification for the required processing fee'
                  ]
              ).map((req, idx) => (
                <li key={idx} className="flex items-start gap-2.5 leading-relaxed">
                  <CheckCircle2 className="w-4 h-4 text-[#2563EB] shrink-0 mt-1" />
                  <span>{req}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-2xl bg-white border border-[#E5E7EB] p-6 space-y-4">
            <h2 className="text-base font-bold text-[#111827]">Processing Information</h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              {service?.processingInfo ||
                'Once payment is confirmed, complete the 3-section form and review your letter details. Administrator verification unlocks your official A4 PDF document for download.'}
            </p>

            <div className="space-y-2.5 pt-2 border-t border-[#E5E7EB] text-sm text-[#111827]">
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-full bg-[#EFF6FF] text-[#2563EB] font-bold text-xs flex items-center justify-center shrink-0">1</span>
                <span>Sign in or create your reusable student account</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-full bg-[#EFF6FF] text-[#2563EB] font-bold text-xs flex items-center justify-center shrink-0">2</span>
                <span>Complete Paystack fee payment</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-full bg-[#EFF6FF] text-[#2563EB] font-bold text-xs flex items-center justify-center shrink-0">3</span>
                <span>Fill Institution, Student & Parent details</span>
              </div>
              <div className="flex items-center gap-3">
                <span className="w-6 h-6 rounded-full bg-[#EFF6FF] text-[#2563EB] font-bold text-xs flex items-center justify-center shrink-0">4</span>
                <span>Receive approval and download A4 PDF</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
