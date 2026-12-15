import React, { useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import {
  Ticket,
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  X,
  MessageCircle,
  ShieldCheck,
  Copy,
  Check,
  RefreshCw,
  ArrowRight
} from 'lucide-react';
import { EnquiryStatus } from '../types/index.ts';

interface TicketResult {
  referenceNumber: string;
  serviceCategory: string;
  subject: string;
  status: EnquiryStatus;
  submittedAt: string;
  adminNotes?: string;
}

export const TicketFollowUpPort: React.FC = () => {
  const { data } = useApp();
  const [ticketInput, setTicketInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [ticketResult, setTicketResult] = useState<TicketResult | null>(null);
  const [copied, setCopied] = useState(false);

  const handleLookup = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const query = ticketInput.trim().toUpperCase();

    if (!query) {
      setErrorMsg('Please enter a ticket reference number (e.g. MNX-2026-8912).');
      setTicketResult(null);
      return;
    }

    setLoading(true);
    setErrorMsg('');
    setTicketResult(null);

    const localMatch = data.enquiries.find(
      (enq) => enq.referenceNumber.toUpperCase() === query
    );

    if (localMatch) {
      setTicketResult({
        referenceNumber: localMatch.referenceNumber,
        serviceCategory: localMatch.serviceCategory,
        subject: localMatch.subject,
        status: localMatch.status,
        submittedAt: localMatch.submittedAt,
        adminNotes: localMatch.adminNotes
      });
      setLoading(false);
      return;
    }

    try {
      const res = await fetch(`/api/tickets/${encodeURIComponent(query)}`);
      if (res.ok) {
        const json = await res.json();
        if (json.success && json.ticket) {
          setTicketResult(json.ticket);
        } else {
          setErrorMsg(`No support ticket found for "${query}". Please check your reference number.`);
        }
      } else {
        setErrorMsg(`No support ticket found for "${query}". Please verify your reference number or contact support.`);
      }
    } catch {
      setErrorMsg('Unable to check ticket status right now. Please try again or contact WhatsApp support.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopy = (ref: string) => {
    navigator.clipboard.writeText(ref);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleClear = () => {
    setTicketInput('');
    setTicketResult(null);
    setErrorMsg('');
  };

  const getStatusBadge = (status: EnquiryStatus) => {
    switch (status) {
      case 'Resolved':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-emerald-50 border border-emerald-200 text-emerald-700 font-semibold text-xs">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>Resolved</span>
          </span>
        );
      case 'In Progress':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EFF6FF] border border-[#38BDF8]/40 text-[#2563EB] font-semibold text-xs">
            <Clock className="w-3.5 h-3.5" />
            <span>Processing</span>
          </span>
        );
      case 'Under Review':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#EFF6FF] border border-[#38BDF8]/40 text-[#2563EB] font-semibold text-xs">
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>Under Review</span>
          </span>
        );
      case 'Closed':
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-100 border border-[#E5E7EB] text-slate-700 font-semibold text-xs">
            <span>Closed</span>
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-700 font-semibold text-xs">
            <Clock className="w-3.5 h-3.5" />
            <span>Pending</span>
          </span>
        );
    }
  };

  const whatsappDeskNumber = (data?.settings?.contactDetails?.whatsapp || '07053157243')
    .replace(/^0/, '234')
    .replace(/[^0-9]/g, '');

  return (
    <section
      aria-label="Support Ticket Follow-Up"
      className="bg-[#EFF6FF] border-t border-[#E5E7EB] py-10 px-4 sm:px-6 lg:px-8"
    >
      <div className="max-w-4xl mx-auto space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#2563EB]">
              <Ticket className="w-4 h-4" />
              <span>Ticket Follow-Up</span>
            </div>
            <h2 className="text-lg sm:text-xl font-bold text-[#111827] mt-0.5">
              Track Your Support or Enquiry Ticket
            </h2>
          </div>
          <p className="text-xs text-slate-600">
            Enter your reference code (e.g. MNX-2026-8912)
          </p>
        </div>

        <form onSubmit={handleLookup}>
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 bg-white p-1.5 rounded-2xl border border-[#E5E7EB] focus-within:border-[#2563EB] transition-colors">
            <div className="relative flex-1 flex items-center">
              <Search className="w-4 h-4 text-[#2563EB] ml-3 mr-2 shrink-0" />
              <input
                type="text"
                value={ticketInput}
                onChange={(e) => {
                  setTicketInput(e.target.value.toUpperCase());
                  setErrorMsg('');
                }}
                placeholder="Enter Ticket Reference (e.g. MNX-2026-8912)"
                className="w-full bg-transparent text-[#111827] placeholder-slate-400 text-sm font-mono-nums focus:outline-hidden px-2 py-2.5"
                aria-label="Ticket Reference"
              />
              {ticketInput && (
                <button
                  type="button"
                  onClick={handleClear}
                  className="p-2 text-slate-400 hover:text-[#111827] transition-colors cursor-pointer"
                  title="Clear input"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>

            <button
              type="submit"
              disabled={loading}
              className="min-h-[44px] px-5 py-2.5 bg-gradient-to-r from-[#38BDF8] to-[#2563EB] disabled:opacity-60 text-white font-semibold text-sm rounded-xl flex items-center justify-center gap-2 cursor-pointer whitespace-nowrap"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  <span>Checking...</span>
                </>
              ) : (
                <>
                  <span>Track Ticket</span>
                  <ArrowRight className="w-4 h-4" />
                </>
              )}
            </button>
          </div>
        </form>

        {errorMsg && (
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {ticketResult && (
          <div className="rounded-2xl bg-white border border-[#E5E7EB] p-5 sm:p-6 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-[#E5E7EB]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-[#EFF6FF] flex items-center justify-center text-[#2563EB]">
                  <Ticket className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-mono-nums text-base font-bold text-[#111827]">
                      {ticketResult.referenceNumber}
                    </span>
                    <button
                      type="button"
                      onClick={() => handleCopy(ticketResult.referenceNumber)}
                      className="text-slate-400 hover:text-[#2563EB] p-1 cursor-pointer"
                      title="Copy Reference"
                    >
                      {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                    </button>
                  </div>
                  <span className="text-xs text-slate-500">Support & Enquiry Record</span>
                </div>
              </div>
              {getStatusBadge(ticketResult.status)}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs">
              <div>
                <span className="text-slate-500 block">Department</span>
                <span className="font-semibold text-[#111827] mt-0.5 block">{ticketResult.serviceCategory}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Subject</span>
                <span className="font-semibold text-[#111827] mt-0.5 block">{ticketResult.subject || 'Consultation Request'}</span>
              </div>
              <div>
                <span className="text-slate-500 block">Submitted</span>
                <span className="font-semibold text-[#111827] font-mono-nums mt-0.5 block">{ticketResult.submittedAt}</span>
              </div>
            </div>

            {ticketResult.adminNotes && (
              <div className="p-3.5 rounded-xl bg-[#EFF6FF] border border-[#E5E7EB] text-xs text-slate-700">
                <strong className="text-[#111827] block mb-1">Advisor Note:</strong>
                {ticketResult.adminNotes}
              </div>
            )}

            <div className="pt-2 border-t border-[#E5E7EB] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <span className="text-xs text-slate-500">Need quick assistance on this ticket?</span>
              <a
                href={`https://wa.me/${whatsappDeskNumber}?text=Hello%20MenMex%20Support,%20following%20up%20on%20ticket:%20${encodeURIComponent(ticketResult.referenceNumber)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="min-h-[40px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs inline-flex items-center justify-center gap-1.5"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Chat on WhatsApp</span>
              </a>
            </div>
          </div>
        )}
      </div>
    </section>
  );
};
