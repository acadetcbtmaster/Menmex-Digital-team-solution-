import React, { useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import {
  Phone,
  Mail,
  Clock,
  MapPin,
  Send,
  CheckCircle2,
  MessageCircle,
  ExternalLink,
  ArrowRight,
} from 'lucide-react';

export const ContactView: React.FC = () => {
  const { data, submitContact, setActiveTab } = useApp();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!name.trim()) {
      setErrorMsg('Please enter your name.');
      return;
    }
    if (!phone.trim()) {
      setErrorMsg('Please enter your telephone or WhatsApp number.');
      return;
    }
    if (!message.trim()) {
      setErrorMsg('Please enter your message.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitContact({
        name: name.trim(),
        email: email.trim(),
        phone: phone.trim(),
        subject: subject.trim() || 'General Inquiry',
        message: message.trim(),
      });

      if (res.success) {
        setSuccessMsg('Your message has been delivered to Menmex Digital Solution team network. Automated alerts have been routed to our admin panel, email, and WhatsApp.');
        setName('');
        setEmail('');
        setPhone('');
        setSubject('');
        setMessage('');
      } else {
        setErrorMsg(res.message || 'Could not deliver message.');
      }
    } catch {
      setErrorMsg('Network error delivering message.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white py-10 sm:py-14 space-y-10">

      {/* Header */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-[#EFF6FF] rounded-3xl p-7 sm:p-10 border border-sky-200/70">
          <div className="max-w-3xl space-y-3">
            <span className="inline-flex items-center px-3 py-1 rounded-full bg-white border border-sky-200 text-xs font-semibold text-[#2563EB]">
              Direct Communication Desk
            </span>
            <h1 className="text-2xl sm:text-4xl font-extrabold text-[#111827] tracking-tight">
              Contact Menmex Digital Solution team network
            </h1>
            <p className="text-slate-600 text-sm leading-relaxed">
              Reach our student support and digital consultancy desks directly via official channels, WhatsApp chat, email, or the contact form below.
            </p>
          </div>
        </div>
      </section>

      {/* Main Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">

          {/* Left Column */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white rounded-3xl border border-[#E5E7EB] p-6 sm:p-7 space-y-5">
              <div>
                <span className="text-xs font-semibold text-[#2563EB] uppercase tracking-wider block">
                  Official Registry Details
                </span>
                <h2 className="text-xl font-bold text-[#111827] mt-0.5">
                  Corporate Contact Information
                </h2>
              </div>

              <div className="space-y-4 text-xs sm:text-sm text-slate-700">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                    <Phone className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-slate-500 text-xs block">Telephone Support</span>
                    <a href={`tel:${data.settings.contactDetails.phone}`} className="font-semibold text-[#111827] hover:text-[#2563EB]">
                      {data.settings.contactDetails.phone}
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <MessageCircle className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-slate-500 text-xs block">WhatsApp Advisory Desk</span>
                    <a
                      href={`https://wa.me/${data.settings.contactDetails.whatsapp.replace(/^0/, '234').replace(/[^0-9]/g, '')}?text=Hello%20Menmex%20Digital%20Solution%20team%20network,%20I%20would%20like%20to%20reach%20your%20consultancy%20desk.`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-emerald-700 hover:underline"
                    >
                      {data.settings.contactDetails.whatsapp} (Instant Chat)
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4" />
                  </div>
                  <div className="min-w-0">
                    <span className="text-slate-500 text-xs block">Official Email</span>
                    <a href={`mailto:${data.settings.contactDetails.email}`} className="font-semibold text-[#111827] hover:text-[#2563EB] break-all">
                      {data.settings.contactDetails.email}
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                    <MapPin className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-slate-500 text-xs block">Address & Coverage</span>
                    <span className="font-semibold text-[#111827] leading-snug block">
                      {data.settings.contactDetails.address}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-xl bg-[#EFF6FF] text-[#2563EB] flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-slate-500 text-xs block">Operating Hours</span>
                    <span className="font-semibold text-[#111827] block">
                      {data.settings.contactDetails.workingHours}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-1">
                <a
                  href={`https://wa.me/${data.settings.contactDetails.whatsapp.replace(/^0/, '234').replace(/[^0-9]/g, '')}?text=Hello%20Menmex%20Digital%20Solution%20team%20network,%20I%20am%20contacting%20you%20from%20your%20official%20website.`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs rounded-xl transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" />
                  <span>Open Direct WhatsApp Conversation</span>
                </a>
              </div>
            </div>

            <div className="bg-[#EFF6FF] rounded-3xl border border-sky-200/70 p-6 space-y-3.5">
              <span className="text-xs font-bold text-[#111827] uppercase tracking-wider block">
                Official Social Media Channels
              </span>
              <div className="space-y-2 text-xs">
                <a
                  href={data.founder.socialLinks.facebook}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#38BDF8] text-[#111827] transition-colors"
                >
                  <span className="font-medium">Facebook Community Page</span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                </a>
                <a
                  href={data.founder.socialLinks.whatsapp}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#38BDF8] text-[#111827] transition-colors"
                >
                  <span className="font-medium">WhatsApp Broadcast Channel</span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                </a>
                <a
                  href={data.founder.socialLinks.youtube}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#38BDF8] text-[#111827] transition-colors"
                >
                  <span className="font-medium">YouTube Video Channel</span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                </a>
                <a
                  href={data.founder.socialLinks.tiktok}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between p-2.5 rounded-xl bg-white border border-[#E5E7EB] hover:border-[#38BDF8] text-[#111827] transition-colors"
                >
                  <span className="font-medium">TikTok Educational Account</span>
                  <ExternalLink className="w-3.5 h-3.5 text-slate-400" />
                </a>
              </div>
            </div>
          </div>

          {/* Right Column */}
          <div className="lg:col-span-7 bg-white rounded-3xl border border-[#E5E7EB] p-6 sm:p-9 space-y-6">
            <div>
              <span className="text-xs font-semibold text-[#2563EB] uppercase tracking-wider block">
                Reach Out Online
              </span>
              <h2 className="text-2xl font-bold text-[#111827] mt-0.5">
                Send an Official Message
              </h2>
              <p className="text-xs sm:text-sm text-slate-600 mt-1">
                Fill in the form below for general enquiries, institutional partnerships, or student support.
              </p>
            </div>

            {successMsg && (
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {errorMsg && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 font-medium">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#111827] uppercase tracking-wider mb-1.5">
                    Your Name <span className="text-[#2563EB]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Chukwuma Eze"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-[#F8FAFC] border border-[#E5E7EB] rounded-xl focus:bg-white focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#111827] uppercase tracking-wider mb-1.5">
                    Phone / WhatsApp Number <span className="text-[#2563EB]">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="e.g. +234 803 000 0000"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-[#F8FAFC] border border-[#E5E7EB] rounded-xl focus:bg-white focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-bold text-[#111827] uppercase tracking-wider mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    placeholder="e.g. user@domain.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-[#F8FAFC] border border-[#E5E7EB] rounded-xl focus:bg-white focus:outline-none focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-[#111827] uppercase tracking-wider mb-1.5">
                    Subject
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. School Portal Partnership"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-[#F8FAFC] border border-[#E5E7EB] rounded-xl focus:bg-white focus:outline-none focus:border-[#2563EB]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#111827] uppercase tracking-wider mb-1.5">
                  Your Message <span className="text-[#2563EB]">*</span>
                </label>
                <textarea
                  required
                  rows={5}
                  placeholder="Type your message here..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-[#F8FAFC] border border-[#E5E7EB] rounded-xl focus:bg-white focus:outline-none focus:border-[#2563EB] resize-y"
                />
              </div>

              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-2xl text-emerald-950 text-xs flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <span className="font-bold block">Automated Dispatch Enabled</span>
                  <p className="text-emerald-800 text-[11px] leading-relaxed">
                    This form automatically alerts our team via Admin Dashboard, Email, and WhatsApp instantly.
                  </p>
                </div>
              </div>

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-3 px-6 bg-gradient-to-r from-[#38BDF8] to-[#2563EB] hover:opacity-95 text-white font-bold text-xs sm:text-sm rounded-xl transition-opacity flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                  <span>{submitting ? 'Transmitting to Admin, Email & WhatsApp...' : 'Transmit Message to MenMex'}</span>
                </button>
              </div>
            </form>

            <div className="pt-4 border-t border-[#E5E7EB] flex items-center justify-between text-xs text-slate-500">
              <span>Have a specific service request?</span>
              <button
                onClick={() => {
                  setActiveTab('consultancy');
                  window.scrollTo({ top: 0, behavior: 'smooth' });
                }}
                className="text-[#2563EB] hover:underline font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <span>Use Consultancy Intake Form</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

        </div>
      </section>

    </div>
  );
};
