import React, { useState, useEffect } from 'react';
import { useApp } from '../context/AppContext.tsx';
import {
  Menu,
  X,
  User,
  Home,
  Briefcase,
  FileText,
  GraduationCap,
  FolderKanban,
  BookOpen,
  MessageSquare,
  Info,
  Phone,
  LogIn,
  ChevronRight
} from 'lucide-react';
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
    { id: 'home', label: 'Home', icon: Home },
    { id: 'services', label: 'Services', icon: Briefcase },
    { id: 'document-services', label: 'Document Services', icon: FileText },
    { id: 'education', label: 'Educational Information', icon: GraduationCap },
    { id: 'projects', label: 'Projects', icon: FolderKanban },
    { id: 'resources', label: 'Resources & FAQs', icon: BookOpen },
    { id: 'consultancy', label: 'Consultancy', icon: MessageSquare },
    { id: 'about', label: 'About Us', icon: Info },
    { id: 'contact', label: 'Contact Us', icon: Phone }
  ];

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileMenuOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileMenuOpen]);

  const handleNavClick = (id: string) => {
    setActiveTab(id);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <header className="portal-header sticky top-0 z-40 w-full">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between gap-4 h-16 min-w-0">
            {/* Left: Menu button (mobile) + Logo & Brand */}
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white hover:bg-white/20 transition-colors cursor-pointer shrink-0"
                aria-label="Open navigation menu"
              >
                <Menu className="w-5 h-5" strokeWidth={1.75} />
              </button>

              <button
                type="button"
                onClick={() => handleNavClick('home')}
                className="flex items-center gap-2.5 cursor-pointer min-w-0 text-left"
              >
                {data?.settings?.logoUrl ? (
                  <img
                    src={data.settings.logoUrl}
                    alt="MENMEX DIGITAL SOLUTION TEAM Logo"
                    className="h-9 w-9 rounded-lg object-contain bg-white p-1 shrink-0 shadow-xs"
                  />
                ) : (
                  <div className="w-9 h-9 rounded-lg bg-white/15 border border-white/25 flex items-center justify-center text-white font-semibold text-base shrink-0">
                    M
                  </div>
                )}
                <span className="text-[15px] sm:text-base font-semibold tracking-tight text-white whitespace-nowrap truncate">
                  MenMex Portal
                </span>
              </button>
            </div>

            {/* Center: Single-line institutional navigation */}
            <nav className="hidden lg:flex items-center gap-1 text-[15px] font-medium">
              {navLinks.map((item) => {
                const isActive = activeTab === item.id;
                return (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => handleNavClick(item.id)}
                    className={`px-3.5 py-2 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? 'bg-white/20 text-white font-semibold'
                        : 'text-white/85 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {item.label}
                  </button>
                );
              })}
            </nav>

            {/* Right: Theme Toggle + User Profile / Portal Access */}
            <div className="flex items-center gap-2 shrink-0">
              <ThemeSwitcher onHeader />

              {studentUser ? (
                <button
                  type="button"
                  onClick={() => handleNavClick('student-portal')}
                  className="min-h-[40px] pl-1.5 pr-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 border border-white/20 text-white text-sm font-medium flex items-center gap-2 cursor-pointer transition-colors whitespace-nowrap shrink-0"
                >
                  {studentUser.profilePhotoUrl ? (
                    <img
                      src={studentUser.profilePhotoUrl}
                      alt={studentUser.fullName}
                      referrerPolicy="no-referrer"
                      className="w-7 h-7 rounded-full object-cover border border-white/40"
                    />
                  ) : (
                    <span className="w-7 h-7 rounded-full bg-white text-[#4161ED] font-semibold text-xs flex items-center justify-center">
                      {studentUser.fullName.charAt(0).toUpperCase()}
                    </span>
                  )}
                  <span className="hidden sm:inline">Dashboard</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => handleNavClick('student-portal')}
                  className="min-h-[40px] px-3.5 sm:px-4 py-2 rounded-lg bg-white hover:bg-white/95 text-[#172033] text-sm font-medium inline-flex items-center justify-center gap-1.5 shadow-xs transition-colors cursor-pointer whitespace-nowrap shrink-0"
                >
                  <LogIn className="w-4 h-4 text-[#4161ED]" strokeWidth={1.75} />
                  <span>Portal Login</span>
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* Mobile Slide-In Navigation Drawer */}
      <div
        className={`lg:hidden fixed inset-0 z-50 transition-opacity duration-200 ${
          mobileMenuOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={!mobileMenuOpen}
      >
        <div
          className="absolute inset-0 bg-[#080B1C]/60 backdrop-blur-[2px]"
          onClick={() => setMobileMenuOpen(false)}
        />
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation menu"
          className={`portal-sidebar-keep absolute top-0 left-0 bottom-0 w-72 max-w-[85vw] bg-white dark:bg-[#0C1424] border-r border-[#E2E7EF] dark:border-[#1E2E46] shadow-xl flex flex-col transition-transform duration-200 ease-out ${
            mobileMenuOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="h-16 px-4 flex items-center justify-between portal-header shrink-0">
            <div className="flex items-center gap-2.5 min-w-0">
              {data?.settings?.logoUrl ? (
                <img
                  src={data.settings.logoUrl}
                  alt="MENMEX DIGITAL SOLUTION TEAM Logo"
                  className="h-8 w-8 rounded-lg object-contain bg-white p-1 shrink-0"
                />
              ) : (
                <div className="w-8 h-8 rounded-lg bg-white/15 border border-white/25 flex items-center justify-center text-white font-semibold text-sm shrink-0">
                  M
                </div>
              )}
              <span className="text-[15px] font-semibold text-white truncate">
                MenMex Portal
              </span>
            </div>
            <button
              type="button"
              onClick={() => setMobileMenuOpen(false)}
              className="min-w-[38px] min-h-[38px] flex items-center justify-center rounded-lg hover:bg-white/15 text-white cursor-pointer"
              aria-label="Close navigation menu"
            >
              <X className="w-5 h-5" strokeWidth={1.75} />
            </button>
          </div>

          <nav className="flex-1 overflow-y-auto p-3 space-y-1">
            {allDrawerLinks.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  type="button"
                  key={item.id}
                  onClick={() => handleNavClick(item.id)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-lg text-[15px] font-medium flex items-center gap-3 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-[#4161ED] text-white'
                      : 'text-[#172033] dark:text-[#D9E3F1] hover:bg-[#F4F6FA] dark:hover:bg-[#192943]'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
                  <span className="flex-1 text-left truncate">{item.label}</span>
                  {isActive && <ChevronRight className="w-4 h-4 shrink-0 opacity-80" />}
                </button>
              );
            })}
          </nav>

          <div className="p-3 border-t border-[#E2E7EF] dark:border-[#1E2E46] space-y-2 shrink-0">
            {studentUser ? (
              <button
                type="button"
                onClick={() => handleNavClick('student-portal')}
                className="w-full min-h-[44px] px-4 rounded-lg bg-[#4161ED] hover:bg-[#3451D1] text-white text-[15px] font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                <User className="w-[18px] h-[18px]" strokeWidth={1.75} />
                <span>Open Dashboard</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleNavClick('student-portal')}
                className="w-full min-h-[44px] px-4 rounded-lg bg-[#4161ED] hover:bg-[#3451D1] text-white text-[15px] font-medium flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-[18px] h-[18px]" strokeWidth={1.75} />
                <span>Sign In / Register</span>
              </button>
            )}
          </div>
        </aside>
      </div>
    </>
  );
};
