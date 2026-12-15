import React, { useEffect, useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { AttestationServiceConfig } from '../types/attestation.ts';
import {
  FileText,
  CheckCircle2,
  Clock,
  ShieldCheck,
  ArrowRight,
  UserCheck,
  CreditCard,
  FileCheck2,
  Lock
} from 'lucide-react';

export const AttestationServiceView: React.FC = () => {
  const { setActiveTab, studentUser } = useApp();
  const [service, setService] = useState<AttestationServiceConfig | null>(null);
  const [gatewayConfigured, setGatewayConfigured] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    fetch('/api/attestation/service')
      .then(res => res.json())
      .then(json => {
        if (json.success && json.service) {
          setService(json.service);
          setGatewayConfigured(Boolean(json.gateway?.configured));
        }
      })
      .catch(err => console.error('Failed to load attestation service details:', err))
      .finally(() => setLoading(false));
  }, []);

  const handleApplyNow = () => {
    setActiveTab('student-portal');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const feeNgn = service?.feeNgn ?? 5000;
  const estMinutes = service?.estimatedMinutes ?? 5;

  return (
    <div className="bg-slate-50 text-slate-900 py-10 sm:py-14">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-10">
        {/* Hero Header */}
        <section className="bg-[#0B1B3D] text-white rounded-xl p-7 sm:p-12 border border-slate-800 shadow-lg">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            <div className="lg:col-span-8 space-y-4">
              <div className="text-xs font-semibold text-sky-300 tracking-wide">
                Official Documentation Service · Menmex Digital Solution Team Network
              </div>
              <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight leading-tight text-white">
                {service?.title || 'PARENT/GUARDIAN ATTESTATION LETTER'}
              </h1>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                {service?.description ||
                  'Official, professionally formatted Parent/Guardian Attestation Letter for university, polytechnic, college of education, scholarship, and institutional documentation across Nigeria and abroad.'}
              </p>

              <div className="flex flex-wrap items-center gap-x-5 gap-y-2 pt-2 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="w-4 h-4 text-sky-400" />
                  <span>Estimated review: ~{estMinutes} minutes</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Administrator verified A4 PDF</span>
                </span>
                <span aria-hidden="true">·</span>
                <span className="inline-flex items-center gap-1.5">
                  <FileText className="w-4 h-4 text-sky-400" />
                  <span>Accepted nationwide</span>
                </span>
              </div>
            </div>

            {/* Fee & Primary Apply Card */}
            <div className="lg:col-span-4 bg-white text-slate-900 rounded-xl p-6 border border-slate-200 space-y-5">
              <div>
                <span className="text-xs font-semibold text-slate-500 block">
                  Official Processing Fee
                </span>
                {loading ? (
                  <div className="h-9 w-32 bg-slate-200 animate-pulse rounded mt-1" />
                ) : (
                  <div className="text-3xl font-extrabold text-[#0B1B3D] tabular-nums mt-1">
                    ₦{feeNgn.toLocaleString()}
                  </div>
                )}
                <span className="text-xs text-slate-500 mt-1 block">
                  One-time fee per attestation application
                </span>
              </div>

              {service && !service.isActive ? (
                <div className="p-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-800 font-medium">
                  This service is temporarily paused by the administrator.
                </div>
              ) : (
                <button
                  onClick={handleApplyNow}
                  className="w-full min-h-[44px] py-3 px-5 bg-sky-600 hover:bg-sky-500 text-white font-bold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <span>{studentUser ? 'Apply Now in Student Portal' : 'Apply Now'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}

              <div className="text-xs text-slate-500 flex items-center gap-2 pt-1 border-t border-slate-100">
                <Lock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span>
                  {gatewayConfigured
                    ? 'Secured by Paystack server-side verification'
                    : 'Online payment secured via Paystack verification'}
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* How It Works & Requirements */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Application Requirements */}
          <div className="lg:col-span-7 bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-5">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Application Requirements</h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Prepare the following details before starting your online attestation application.
              </p>
            </div>

            <ul className="space-y-3">
              {(service?.requirements && service.requirements.length > 0
                ? service.requirements
                : [
                    'Registered student account with verified email and active phone number',
                    'Complete institutional recipient details (Institution Name, Recipient Designation such as The Registrar, Address, City, State)',
                    'Student full name and official Registration / Matriculation / UTME number',
                    'Parent or Guardian full name, relationship (Biological Father, Biological Mother, or Guardian), phone number, and residential address',
                    'Successful online processing fee confirmation before unlocking the form'
                  ]
              ).map((req, idx) => (
                <li key={idx} className="flex items-start gap-3 text-sm text-slate-700 leading-relaxed">
                  <CheckCircle2 className="w-4 h-4 text-sky-600 shrink-0 mt-1" />
                  <span>{req}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* Processing Information */}
          <div className="lg:col-span-5 bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-5">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Processing Information</h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Transparent step-by-step verification and official A4 PDF delivery.
              </p>
            </div>

            <p className="text-sm text-slate-700 leading-relaxed">
              {service?.processingInfo ||
                'Estimated processing time is approximately 5 minutes after submission. Every submitted application undergoes automatic validation followed by mandatory administrator verification before the official A4 PDF is unlocked for download.'}
            </p>

            <div className="space-y-3 pt-2 border-t border-slate-100 text-xs sm:text-sm text-slate-700">
              <div className="flex items-center gap-3">
                <UserCheck className="w-4 h-4 text-sky-600 shrink-0" />
                <span>01. Sign in or create a single reusable student account</span>
              </div>
              <div className="flex items-center gap-3">
                <CreditCard className="w-4 h-4 text-sky-600 shrink-0" />
                <span>02. Pay processing fee & unlock form upon server verification</span>
              </div>
              <div className="flex items-center gap-3">
                <FileText className="w-4 h-4 text-sky-600 shrink-0" />
                <span>03. Complete Institution, Student & Parent/Guardian sections</span>
              </div>
              <div className="flex items-center gap-3">
                <FileCheck2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>04. Administrator reviews (~5 mins est.) & unlocks A4 PDF</span>
              </div>
            </div>

            <div className="pt-2">
              <button
                onClick={handleApplyNow}
                className="w-full min-h-[44px] py-2.5 px-4 bg-[#0B1B3D] hover:bg-slate-800 text-white font-semibold text-sm rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
              >
                <span>Open Student Portal & Apply</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
