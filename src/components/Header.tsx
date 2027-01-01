import React, { useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { Menu, X, ArrowRight, User } from 'lucide-react';
import { ThemeSwitcher } from './ThemeSwitcher.tsx';

export const Header: React.FC = () => {
  const { activeTab, setActiveTab, data, studentUser } = useApp();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const navLinks = [
    { id: 'home', label: 'Home' },
    { id: 'services', label: 'Services' },
    { id: 'document-services', label: 'Documents' },
    { id: 'education', label: 'Education' },
    { id: 'contact', label: 'Contact' }
  ];

  const allDrawerLinks = [
    { id: 'home', label: 'Home' },
    { id: 'services', label: 'Services' },
    { id: 'document-services', label: 'Document Services' },
    { id: 'education', label: 'Educational Information' },
    { id: 'projects', label: 'Projects' },
    { id: 'resources', label: 'Resources & FAQs' },
    { id: 'consultancy', label: 'Consultancy' },
    { id: 'about', label: 'About Us' },
    { id: 'contact', label: 'Contact Us' }
  ];

  const handleNavClick = (id: string) => {
    setActiveTab(id);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#E5E7EB] text-[#111827]">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="flex items-center justify-between gap-3 h-16 min-w-0">
          {/* Left: MENMEX DIGITAL SOLUTION TEAM Logo & Branding */}
          <button
            type="button"
            onClick={() => handleNavClick('home')}
            className="flex items-center gap-2.5 cursor-pointer min-w-0 text-left group"
          >
            {data?.settings?.logoUrl ? (
              <img
                src={data.settings.logoUrl}
                alt="MENMEX DIGITAL SOLUTION TEAM Logo"
                className="h-9 w-9 rounded-xl object-contain border border-[#E5E7EB] bg-[#EFF6FF] p-1 shrink-0"
              />
            ) : (
              <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-[#38BDF8] to-[#2563EB] flex items-center justify-center text-white font-bold text-sm shrink-0">
                M
              </div>
            )}
            <div className="flex flex-col min-w-0 leading-tight">
              <span className="text-xs sm:text-sm font-bold tracking-tight text-[#111827] truncate">
                MENMEX DIGITAL
              </span>
              <span className="text-[11px] font-bold text-[#2563EB] tracking-wide truncate">
                SOLUTION TEAM
              </span>
            </div>
          </button>

          {/* Center: Clean Navigation */}
          <nav className="hidden lg:flex items-center gap-7 text-sm font-medium">
            {navLinks.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={`relative py-1.5 transition-colors whitespace-nowrap cursor-pointer ${
                    isActive
                      ? 'text-[#2563EB] font-semibold'
                      : 'text-slate-600 hover:text-[#111827]'
                  }`}
                >
                  {item.label}
                  {isActive && (
                    <span className="absolute bottom-0 left-0 w-full h-0.5 bg-gradient-to-r from-[#38BDF8] to-[#2563EB] rounded-full" />
                  )}
                </button>
              );
            })}
          </nav>

          {/* Right: Theme Switcher + Login & Get Started (or Dashboard when signed in) + Mobile Menu */}
          <div className="flex items-center gap-2 shrink-0">
            <ThemeSwitcher />
            {studentUser ? (
              <button
                type="button"
                onClick={() => handleNavClick('student-portal')}
                className="min-h-[40px] px-3.5 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs sm:text-sm font-semibold flex items-center gap-2 cursor-pointer shadow-xs hover:opacity-95 transition-opacity"
              >
                <User className="w-4 h-4" />
                <span>Dashboard</span>
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleNavClick('student-portal')}
                  className="hidden sm:inline-flex min-h-[40px] px-4 py-2 rounded-xl border border-[#E5E7EB] bg-white hover:bg-[#EFF6FF] hover:border-[#38BDF8] text-[#111827] text-sm font-semibold items-center justify-center transition-colors cursor-pointer"
                >
                  Login
                </button>
                <button
                  type="button"
                  onClick={() => handleNavClick('student-portal')}
                  className="min-h-[40px] px-3.5 sm:px-4 py-2 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 shadow-xs hover:opacity-95 transition-opacity cursor-pointer"
                >
                  <span>Get Started</span>
                  <ArrowRight className="w-3.5 h-3.5 hidden sm:inline" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="lg:hidden min-w-[44px] min-h-[44px] flex items-center justify-center rounded-xl border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF] transition-colors cursor-pointer"
              aria-label="Toggle navigation menu"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </div>

      {/* Compact Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="lg:hidden bg-white border-t border-[#E5E7EB] px-4 py-4 space-y-1.5">
          {allDrawerLinks.map((item) => (
            <button
              type="button"
              key={item.id}
              onClick={() => handleNavClick(item.id)}
              className={`w-full min-h-[44px] text-left px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors cursor-pointer ${
                activeTab === item.id
                  ? 'bg-[#EFF6FF] text-[#2563EB] font-semibold'
                  : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              {item.label}
            </button>
          ))}

          {!studentUser && (
            <div className="pt-2 mt-2 border-t border-[#E5E7EB] grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleNavClick('student-portal')}
                className="min-h-[44px] rounded-xl border border-[#E5E7EB] text-sm font-semibold text-[#111827] hover:bg-[#EFF6FF] cursor-pointer"
              >
                Login
              </button>
              <button
                type="button"
                onClick={() => handleNavClick('student-portal')}
                className="min-h-[44px] rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-sm font-semibold text-white cursor-pointer"
              >
                Get Started
              </button>
            </div>
          )}
        </div>
      )}
    </header>
  );
};
