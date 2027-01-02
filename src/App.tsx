/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppProvider, useApp } from './context/AppContext.tsx';
import { ThemeProvider } from './context/ThemeContext.tsx';
import { Header } from './components/Header.tsx';
import { Footer } from './components/Footer.tsx';
import { ArticleModal } from './components/ArticleModal.tsx';
import { WelcomeNoticeGate } from './components/WelcomeNoticeGate.tsx';
import { HomeView } from './views/HomeView.tsx';
import { AboutView } from './views/AboutView.tsx';
import { ServicesView } from './views/ServicesView.tsx';
import { EducationView } from './views/EducationView.tsx';
import { ProjectsView } from './views/ProjectsView.tsx';
import { ResourcesView } from './views/ResourcesView.tsx';
import { ConsultancyView } from './views/ConsultancyView.tsx';
import { ContactView } from './views/ContactView.tsx';
import { AdminDashboardView } from './views/AdminDashboardView.tsx';
import { AttestationServiceView } from './views/AttestationServiceView.tsx';
import { DocumentServicesView } from './views/DocumentServicesView.tsx';
import { DocumentCategoryView } from './views/DocumentCategoryView.tsx';
import { AffidavitServicesView } from './views/AffidavitServicesView.tsx';
import { StudentPortalView } from './views/StudentPortalView.tsx';
import { MessageCircle } from 'lucide-react';

const AppContent: React.FC = () => {
  const { activeTab, data, studentUser, adminUser } = useApp();

  // Dedicated app shells (Student Dashboard when signed in, Admin Dashboard when signed in)
  // manage their own top navigation / sidebar / mobile bottom navigation cleanly without stacked headers.
  const isAuthenticatedStudentApp = activeTab === 'student-portal' && Boolean(studentUser);
  const isAuthenticatedAdminApp = activeTab === 'admin' && Boolean(adminUser);
  const hidePublicChrome = isAuthenticatedStudentApp || isAuthenticatedAdminApp;

  const renderActiveView = () => {
    switch (activeTab) {
      case 'home':
        return <HomeView />;
      case 'about':
        return <AboutView />;
      case 'services':
        return <ServicesView />;
      case 'document-services':
        return <DocumentServicesView />;
      case 'document-category':
        return <DocumentCategoryView />;
      case 'affidavit-services':
        return <AffidavitServicesView />;
      case 'attestation':
        return <AttestationServiceView />;
      case 'student-portal':
        return <StudentPortalView />;
      case 'education':
        return <EducationView />;
      case 'projects':
        return <ProjectsView />;
      case 'resources':
        return <ResourcesView />;
      case 'consultancy':
        return <ConsultancyView />;
      case 'contact':
        return <ContactView />;
      case 'admin':
        return <AdminDashboardView />;
      default:
        return <HomeView />;
    }
  };

  return (
    <div className="app-shell-root min-h-screen flex flex-col bg-[#F4F6FA] dark:bg-[#080B1C] text-[#172033] dark:text-[#D9E3F1] font-sans w-full max-w-full overflow-x-hidden transition-colors duration-200">
      {!hidePublicChrome && <Header />}

      <main className="flex-1 w-full max-w-full overflow-x-hidden">
        {renderActiveView()}
      </main>

      {!hidePublicChrome && <Footer />}

      {/* Global Article Reading Modal */}
      <ArticleModal />

      {/* Admin-Controlled Full-Screen Welcome & Instruction Notice */}
      <WelcomeNoticeGate />

      {/* Direct WhatsApp Support Shortcut on Public Views */}
      {!hidePublicChrome && (
        <aside aria-label="WhatsApp quick support" className="portal-sidebar-keep">
          <a
            href={`https://wa.me/${(data?.settings?.contactDetails?.whatsapp || '07053157243').replace(/^0/, '234').replace(/[^0-9]/g, '')}?text=Hello%20MENMEX%20DIGITAL%20SOLUTION%20TEAM%2C%20I%20would%20like%20assistance.`}
            target="_blank"
            rel="noopener noreferrer"
            className="fixed bottom-5 right-5 z-40 bg-emerald-600 hover:bg-emerald-700 text-white p-3.5 rounded-full shadow-md transition-all flex items-center gap-2 group cursor-pointer"
            title="Chat on WhatsApp"
          >
            <MessageCircle className="w-5 h-5" strokeWidth={1.75} />
            <span className="text-sm font-medium max-w-0 overflow-hidden whitespace-nowrap group-hover:max-w-xs transition-all duration-300">
              WhatsApp Support
            </span>
          </a>
        </aside>
      )}
    </div>
  );
};

export default function App() {
  return (
    <ThemeProvider>
      <AppProvider>
        <AppContent />
      </AppProvider>
    </ThemeProvider>
  );
}
