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
        setSuccessMsg('Your message has been received by MENMEX DIGITAL SOLUTION TEAM. Our support team will respond using the contact details you provided.');
        setName('');
        setEmail('');
        setPhone('');
        setSubject('');
        setMessage('');
      } else {
        setErrorMsg(res.message || 'Unable to submit your message. Please try again.');
      }
    } catch {
      setErrorMsg('Network error delivering message.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-[#F4F6FA] dark:bg-[#080B1C] py-10 sm:py-12 space-y-8 transition-colors duration-200">
      {/* Header */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white dark:bg-[#101B2B] rounded-xl p-6 sm:p-8 border border-[#E2E7EF] dark:border-[#1E2E46]">
          <div className="max-w-3xl space-y-2">
            <p className="text-sm font-medium text-[#4161ED] dark:text-[#7C96FA]">
              Contact &amp; Support
            </p>
            <h1 className="text-[24px] sm:text-[28px] font-semibold text-[#172033] dark:text-[#D9E3F1] tracking-tight">
              Contact MENMEX DIGITAL SOLUTION TEAM
            </h1>
            <p className="text-[#5B677D] dark:text-[#8FA3BF] text-[15px] leading-relaxed">
              Reach our support and advisory desk via telephone, WhatsApp, email, or the enquiry form below.
            </p>
          </div>
        </div>
      </section>

      {/* Main Grid */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Column */}
          <div className="lg:col-span-5 space-y-6">
            <div className="bg-white dark:bg-[#101B2B] rounded-xl border border-[#E2E7EF] dark:border-[#1E2E46] p-6 space-y-5">
              <div>
                <span className="text-xs font-medium text-[#4161ED] dark:text-[#7C96FA] block">
                  Official Details
                </span>
                <h2 className="text-[18px] sm:text-[20px] font-semibold text-[#172033] dark:text-[#D9E3F1] mt-0.5">
                  Contact Information
                </h2>
              </div>

              <div className="space-y-4 text-sm text-[#172033] dark:text-[#D9E3F1]">
                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#EEF2FF] dark:bg-[#192943] text-[#4161ED] dark:text-[#7C96FA] flex items-center justify-center shrink-0">
                    <Phone className="w-4 h-4" strokeWidth={1.75} />
                  </div>
                  <div>
                    <span className="text-[#5B677D] dark:text-[#8FA3BF] text-xs block">Telephone Support</span>
                    <a href={`tel:${data.settings.contactDetails.phone}`} className="font-semibold hover:text-[#4161ED] font-mono-nums">
                      {data.settings.contactDetails.phone}
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                    <MessageCircle className="w-4 h-4" strokeWidth={1.75} />
                  </div>
                  <div>
                    <span className="text-[#5B677D] dark:text-[#8FA3BF] text-xs block">WhatsApp Advisory Desk</span>
                    <a
                      href={`https://wa.me/${data.settings.contactDetails.whatsapp.replace(/^0/, '234').replace(/[^0-9]/g, '')}?text=Hello%20MENMEX%20DIGITAL%20SOLUTION%20TEAM%2C%20I%20would%20like%20to%20reach%20your%20support%20desk.`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="font-semibold text-emerald-700 dark:text-emerald-400 hover:underline font-mono-nums"
                    >
                      {data.settings.contactDetails.whatsapp} (WhatsApp)
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#EEF2FF] dark:bg-[#192943] text-[#4161ED] dark:text-[#7C96FA] flex items-center justify-center shrink-0">
                    <Mail className="w-4 h-4" strokeWidth={1.75} />
                  </div>
                  <div className="min-w-0">
                    <span className="text-[#5B677D] dark:text-[#8FA3BF] text-xs block">Official Email</span>
                    <a href={`mailto:${data.settings.contactDetails.email}`} className="font-semibold hover:text-[#4161ED] break-all">
                      {data.settings.contactDetails.email}
                    </a>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#EEF2FF] dark:bg-[#192943] text-[#4161ED] dark:text-[#7C96FA] flex items-center justify-center shrink-0">
                    <MapPin className="w-4 h-4" strokeWidth={1.75} />
                  </div>
                  <div>
                    <span className="text-[#5B677D] dark:text-[#8FA3BF] text-xs block">Address &amp; Coverage</span>
                    <span className="font-medium leading-snug block">
                      {data.settings.contactDetails.address}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <div className="w-9 h-9 rounded-lg bg-[#EEF2FF] dark:bg-[#192943] text-[#4161ED] dark:text-[#7C96FA] flex items-center justify-center shrink-0">
                    <Clock className="w-4 h-4" strokeWidth={1.75} />
                  </div>
                  <div>
                    <span className="text-[#5B677D] dark:text-[#8FA3BF] text-xs block">Operating Hours</span>
                    <span className="font-medium block">
                      {data.settings.contactDetails.workingHours}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-1">
                <a
                  href={`https://wa.me/${data.settings.contactDetails.whatsapp.replace(/^0/, '234').replace(/[^0-9]/g, '')}?text=Hello%20MENMEX%20DIGITAL%20SOLUTION%20TEAM%2C%20I%20am%20contacting%20you%20via%20your%20website.`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full min-h-[44px] py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-sm rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
                >
                  <MessageCircle className="w-4 h-4" strokeWidth={1.75} />
                  <span>Contact on WhatsApp</span>
                </a>
              </div>
            </div>

            <div className="bg-white dark:bg-[#101B2B] rounded-xl border border-[#E2E7EF] dark:border-[#1E2E46] p-6 space-y-3">
              <span className="text-sm font-semibold text-[#172033] dark:text-[#D9E3F1] block">
                Official Social Media Channels
              </span>
              <div className="space-y-2 text-sm">
                {[
                  { label: 'Facebook Community Page', href: data.founder.socialLinks.facebook },
                  { label: 'WhatsApp Broadcast Channel', href: data.founder.socialLinks.whatsapp },
                  { label: 'YouTube Video Channel', href: data.founder.socialLinks.youtube },
                  { label: 'TikTok Educational Account', href: data.founder.socialLinks.tiktok }
                ].map((ch) => (
                  <a
                    key={ch.label}
                    href={ch.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex items-center justify-between p-3 rounded-lg bg-[#F4F6FA] dark:bg-[#192943] border border-[#DDE2E9] dark:border-[#263A59] hover:border-[#4161ED] text-[#172033] dark:text-[#D9E3F1] transition-colors"
                  >
                    <span className="font-medium">{ch.label}</span>
                    <ExternalLink className="w-4 h-4 text-[#5B677D] dark:text-[#8FA3BF]" strokeWidth={1.75} />
                  </a>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column */}
          <div className="lg:col-span-7 bg-white dark:bg-[#101B2B] rounded-xl border border-[#E2E7EF] dark:border-[#1E2E46] p-6 sm:p-8 space-y-6">
            <div>
              <span className="text-xs font-medium text-[#4161ED] dark:text-[#7C96FA] block">
                Reach Out Online
              </span>
              <h2 className="text-[20px] font-semibold text-[#172033] dark:text-[#D9E3F1] mt-0.5">
                Send an Official Message
              </h2>
              <p className="text-sm text-[#5B677D] dark:text-[#8FA3BF] mt-1">
                Fill in the form below for general enquiries, institutional partnerships, or student support.
              </p>
            </div>

            {successMsg && (
              <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800 flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span>{successMsg}</span>
              </div>
            )}

            {errorMsg && (
              <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800 font-medium">
                {errorMsg}
              </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[15px] font-semibold text-[#172033] dark:text-[#D9E3F1] mb-1.5">
                    Your Name <span className="text-[#4161ED]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Chukwuma Eze"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="portal-input w-full"
                  />
                </div>

                <div>
                  <label className="block text-[15px] font-semibold text-[#172033] dark:text-[#D9E3F1] mb-1.5">
                    Phone / WhatsApp Number <span className="text-[#4161ED]">*</span>
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="e.g. +234 803 000 0000"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="portal-input w-full"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[15px] font-semibold text-[#172033] dark:text-[#D9E3F1] mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    placeholder="e.g. user@domain.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="portal-input w-full"
                  />
                </div>

                <div>
                  <label className="block text-[15px] font-semibold text-[#172033] dark:text-[#D9E3F1] mb-1.5">
                    Subject
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. School Portal Partnership"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="portal-input w-full"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[15px] font-semibold text-[#172033] dark:text-[#D9E3F1] mb-1.5">
                  Your Message <span className="text-[#4161ED]">*</span>
                </label>
                <textarea
                  required
                  rows={5}
                  placeholder="Type your message here..."
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="portal-input w-full resize-y"
                />
              </div>

              <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-lg text-emerald-950 text-sm flex items-start gap-2.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <div className="space-y-0.5">
                  <span className="font-semibold block">Direct Delivery</span>
                  <p className="text-emerald-800 text-xs leading-relaxed">
                    Submitted enquiries are recorded in our support queue and forwarded to our team via email and WhatsApp notification.
                  </p>
                </div>
              </div>

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={submitting}
                  className="portal-btn-primary w-full min-h-[46px] py-2.5 px-6 text-[15px] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-4 h-4" strokeWidth={1.75} />
                  <span>{submitting ? 'Sending Message...' : 'Send Message'}</span>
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
