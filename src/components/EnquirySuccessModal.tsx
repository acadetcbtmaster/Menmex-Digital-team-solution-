import React from 'react';
import { CheckCircle, Copy, MessageCircle, ArrowRight } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';

interface EnquirySuccessModalProps {
  referenceNumber: string;
  fullName: string;
  serviceCategory: string;
  whatsappNumber: string;
  onClose: () => void;
}

export const EnquirySuccessModal: React.FC<EnquirySuccessModalProps> = ({
  referenceNumber,
  fullName,
  serviceCategory,
  onClose,
}) => {
  const { data } = useApp();
  const [copied, setCopied] = React.useState(false);

  const handleCopy = () => {
    navigator.clipboard.writeText(referenceNumber);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleOpenWhatsApp = () => {
    const rawNum = data?.settings?.contactDetails?.whatsapp || '07053157243';
    const cleanNum = rawNum.replace(/^0/, '234').replace(/[^0-9]/g, '');
    const text = encodeURIComponent(
      `Hello MENMEX DIGITAL SOLUTION TEAM,\n\nMy name is ${fullName}. I have submitted an enquiry regarding *${serviceCategory}*.\n\nReference Number: *${referenceNumber}*.\n\nPlease advise on the next steps.`
    );
    window.open(`https://wa.me/${cleanNum}?text=${text}`, '_blank');
  };

  return (
    <div
      className="fixed inset-0 z-50 overflow-y-auto bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl shadow-xl max-w-md w-full overflow-hidden border border-[#E5E7EB] text-[#111827]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-[#EFF6FF] p-6 text-center border-b border-sky-200/70">
          <div className="w-12 h-12 rounded-2xl bg-white border border-sky-200 text-[#2563EB] mx-auto flex items-center justify-center mb-3">
            <CheckCircle className="w-6 h-6" />
          </div>
          <h2 className="text-xl font-bold tracking-tight text-[#111827]">
            Enquiry Submitted
          </h2>
          <p className="text-xs text-[#2563EB] mt-1 font-normal">
            Your request has been logged and forwarded to our team.
          </p>
        </div>

        <div className="p-6 space-y-5">
          <div className="bg-[#F8FAFC] border border-[#E5E7EB] rounded-2xl p-4 text-center">
            <span className="text-[11px] font-semibold text-slate-500 uppercase tracking-wider block mb-1">
              Your Official Reference Number
            </span>
            <div className="flex items-center justify-center gap-2">
              <span className="text-2xl font-mono font-bold text-[#2563EB] tracking-wider">
                {referenceNumber}
              </span>
              <button
                onClick={handleCopy}
                className="p-1.5 rounded-xl hover:bg-white border border-transparent hover:border-[#E5E7EB] text-slate-600 transition-colors cursor-pointer"
                title="Copy reference number"
              >
                <Copy className="w-4 h-4" />
              </button>
            </div>
            {copied && (
              <span className="text-[11px] text-emerald-600 font-medium mt-1 block">
                Reference copied to clipboard!
              </span>
            )}
          </div>

          <div className="bg-emerald-50/70 border border-emerald-200 rounded-2xl p-4 space-y-2 text-xs">
            <span className="font-bold text-emerald-950 text-[11px] uppercase tracking-wider block">
              Submission Status
            </span>
            <div className="flex items-center gap-2 text-emerald-900 font-normal">
              <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Admin Panel: Request recorded with tracking reference</span>
            </div>
            <div className="flex items-center gap-2 text-emerald-900 font-normal">
              <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>Email: Notification sent to our support inbox</span>
            </div>
            <div className="flex items-center gap-2 text-emerald-900 font-normal">
              <CheckCircle className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>WhatsApp: Alert queued for follow-up</span>
            </div>
          </div>

          <div className="text-xs text-slate-600 space-y-1.5 leading-relaxed">
            <p>
              Please retain your reference number for follow-up enquiries.
            </p>
            <p>
              Our <strong>{serviceCategory}</strong> desk will respond via WhatsApp or email.
            </p>
          </div>

          <div className="space-y-2 pt-1">
            <button
              onClick={handleOpenWhatsApp}
              className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Contact Us on WhatsApp</span>
            </button>
            <button
              onClick={onClose}
              className="w-full py-2.5 px-4 bg-[#EFF6FF] hover:bg-sky-100 text-[#2563EB] font-bold text-xs rounded-xl transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <span>Return to Portal</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
