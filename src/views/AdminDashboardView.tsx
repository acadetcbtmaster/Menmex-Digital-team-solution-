import React, { useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import { EducationalArticle, ProjectItem, ServiceItem, EnquiryStatus, EnquiryRecord, AutomationSettings } from '../types/index.ts';
import { ImageUploader } from '../components/ImageUploader.tsx';
import { VerifiedBadge, GoogleVerifiedBusinessCard } from '../components/VerifiedBadge.tsx';
import { AdminAttestationPanel } from '../components/AdminAttestationPanel.tsx';
import { AdminAffidavitPanel } from '../components/AdminAffidavitPanel.tsx';
import { AdminDocumentCatalogManager } from '../components/AdminDocumentCatalogManager.tsx';
import { AdminDocumentTemplatesPanel } from '../components/AdminDocumentTemplatesPanel.tsx';
import { AdminAlarmPanel } from '../components/AdminAlarmPanel.tsx';
import { AdminLiveAlarmWatcher } from '../components/AdminLiveAlarmWatcher.tsx';
import { AdminUnifiedApplicationsPanel } from '../components/AdminUnifiedApplicationsPanel.tsx';
import { AdminAccountsPanel } from '../components/AdminAccountsPanel.tsx';
import { EmailSetupPanel } from '../components/EmailSetupPanel.tsx';
import { AdminWelcomeNoticePanel } from '../components/AdminWelcomeNoticePanel.tsx';
import { AdminStatusMessagesPanel } from '../components/AdminStatusMessagesPanel.tsx';
import { ThemeSwitcher } from '../components/ThemeSwitcher.tsx';
import { 
  ShieldCheck, 
  Lock, 
  LogOut, 
  Plus, 
  Edit3, 
  Trash2, 
  CheckCircle2, 
  Search, 
  MessageSquare, 
  FileText, 
  Briefcase, 
  Layers, 
  User, 
  Settings, 
  Globe, 
  ExternalLink,
  MessageCircle,
  Save,
  RotateCcw,
  Eye,
  EyeOff,
  Key,
  AlertCircle,
  Loader2,
  X,
  Bell,
  Mail,
  Smartphone,
  Send,
  Activity,
  Check,
  Radio,
  Copy,
  LayoutDashboard,
  CreditCard,
  Users,
  FileCheck2,
  Home,
  ArrowRight,
  Megaphone,
  Menu,
  PanelLeftClose,
  PanelLeftOpen
} from 'lucide-react';

export const AdminDashboardView: React.FC = () => {
  const {
    data,
    adminUser,
    adminLogin,
    adminLogout,
    updateEnquiryStatus,
    markContactRead,
    createArticle,
    updateArticle,
    deleteArticle,
    createProject,
    updateProject,
    deleteProject,
    updateService,
    updateFounder,
    updateSettings,
    updateAutomationSettings,
    testNotificationDispatch,
    changeAdminPassword,
    resetToInitialData,
    setSelectedArticle,
    setActiveTab,
    authFetch
  } = useApp();

  // Authentication State (Super Admin passcode OR Sub-Admin email/username + password)
  const [adminIdentifier, setAdminIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState('');
  const [authenticating, setAuthenticating] = useState(false);

  // Password Modification State
  const [currentPasswordInput, setCurrentPasswordInput] = useState('');
  const [newPasswordInput, setNewPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [passwordChangeStatus, setPasswordChangeStatus] = useState<{ type: 'idle' | 'loading' | 'success' | 'error'; message?: string }>({ type: 'idle' });

  // Organized Admin Navigation (RBAC-filtered per admin account)
  type AdminSection = 'overview' | 'applications' | 'status-messages' | 'users' | 'services' | 'payments' | 'documents' | 'welcome-notice' | 'settings' | 'admins';
  const [adminSection, setAdminSection] = useState<AdminSection>('overview');
  const [adminSidebarCollapsed, setAdminSidebarCollapsed] = useState(false);
  const [adminMobileDrawerOpen, setAdminMobileDrawerOpen] = useState(false);

  // Active Admin Sub-Section
  const [activeAdminTab, setActiveAdminTab] = useState<
    'overview' | 'all-applications' | 'status-messages' | 'enquiries' | 'attestation' | 'affidavits' | 'articles' | 'projects' | 'services' | 'founder' | 'announcements' | 'contacts' | 'settings' | 'automation' | 'welcome-notice' | 'security' | 'attestation-users' | 'attestation-service' | 'attestation-payments' | 'attestation-documents' | 'document-catalog' | 'affidavit-catalog' | 'document-templates' | 'admin-accounts'
  >('overview');

  const isSuperAdmin = Boolean(
    adminUser &&
      (adminUser.id === 'admin' ||
        (adminUser.isSuperAdmin === true && adminUser.adminRole === 'super_admin'))
  );
  const hasPerm = (perm: string): boolean => {
    if (isSuperAdmin) return true;
    return Boolean(adminUser?.permissions?.includes(perm));
  };
  const canViewUsers = Boolean(adminUser && (hasPerm('manage_users') || isSuperAdmin));
  const [registeredUsersCount, setRegisteredUsersCount] = useState<number | null>(null);

  React.useEffect(() => {
    if (!canViewUsers) {
      setRegisteredUsersCount(null);
      return;
    }
    if (adminSection !== 'overview' && adminSection !== 'users' && registeredUsersCount !== null) {
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const res = await authFetch('/api/admin/attestation/users', {}, 'admin');
        if (!res.ok) return;
        const json = await res.json();
        if (!cancelled && json?.success && Array.isArray(json.users)) {
          setRegisteredUsersCount(json.users.length);
        }
      } catch {
        // Leave existing count unchanged on transient network failure
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [canViewUsers, adminSection, authFetch]);

  const selectAdminSection = (section: AdminSection) => {
    setAdminSection(section);
    if (section === 'overview') setActiveAdminTab('overview');
    else if (section === 'applications') setActiveAdminTab('all-applications');
    else if (section === 'status-messages') setActiveAdminTab('status-messages');
    else if (section === 'users') {
      if (hasPerm('manage_users')) setActiveAdminTab('attestation-users');
      else if (hasPerm('manage_applications')) setActiveAdminTab('contacts');
      else setActiveAdminTab('overview');
    } else if (section === 'services') {
      if (hasPerm('manage_services')) setActiveAdminTab('affidavit-catalog');
      else if (hasPerm('manage_documents')) setActiveAdminTab('document-templates');
      else if (hasPerm('manage_content')) setActiveAdminTab('articles');
      else setActiveAdminTab('overview');
    } else if (section === 'payments') setActiveAdminTab('attestation-payments');
    else if (section === 'documents') {
      if (hasPerm('manage_documents')) setActiveAdminTab('attestation-documents');
      else setActiveAdminTab('announcements');
    } else if (section === 'welcome-notice') {
      setActiveAdminTab('welcome-notice');
    } else if (section === 'settings') {
      if (hasPerm('site_settings')) setActiveAdminTab('settings');
      else if (hasPerm('manage_content')) setActiveAdminTab('founder');
      else if (hasPerm('manage_automation')) setActiveAdminTab('automation');
      else setActiveAdminTab('overview');
    } else if (section === 'admins') {
      setActiveAdminTab('admin-accounts');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Enquiries Management State
  const [enquiryStatusFilter, setEnquiryStatusFilter] = useState<string>('All');
  const [enquirySearch, setEnquirySearch] = useState('');
  const [selectedEnquiry, setSelectedEnquiry] = useState<EnquiryRecord | null>(null);
  const [editingNotes, setEditingNotes] = useState('');
  const [editingStatus, setEditingStatus] = useState<EnquiryStatus>('New');

  // Article Modal State
  const [articleModalOpen, setArticleModalOpen] = useState(false);
  const [editingArticleId, setEditingArticleId] = useState<string | null>(null);
  const [articleForm, setArticleForm] = useState<Partial<EducationalArticle>>({
    title: '',
    category: 'JAMB Updates',
    isOfficialAnnouncement: true,
    officialSource: 'Joint Admissions and Matriculation Board (JAMB)',
    officialSourceUrl: '',
    readTime: '4 min read',
    excerpt: '',
    content: '',
    featuredImage: '',
    tags: ['Admissions', '2026', 'Guidelines']
  });

  // Project Modal State
  const [projectModalOpen, setProjectModalOpen] = useState(false);
  const [editingProjectId, setEditingProjectId] = useState<string | null>(null);
  const [projectForm, setProjectForm] = useState<Partial<ProjectItem>>({
    title: '',
    category: 'Educational Technology & Software',
    description: '',
    image: '',
    status: 'Active / Live',
    externalUrl: '',
    technologies: ['React', 'Node.js', 'Express', 'Tailwind CSS'],
    impactMetric: ''
  });

  // Service Modal State
  const [serviceModalOpen, setServiceModalOpen] = useState(false);
  const [editingServiceId, setEditingServiceId] = useState<string | null>(null);
  const [serviceForm, setServiceForm] = useState<Partial<ServiceItem>>({
    title: '',
    tagline: '',
    description: '',
    categoryName: '',
    isActive: true,
    features: []
  });
  const [featuresInput, setFeaturesInput] = useState('');
  const [serviceSavedMessage, setServiceSavedMessage] = useState('');

  // Founder Profile State
  const [founderForm, setFounderForm] = useState(data.founder);
  const [founderSaved, setFounderSaved] = useState(false);

  // Settings State
  const [settingsForm, setSettingsForm] = useState(data.settings);
  const [settingsSaved, setSettingsSaved] = useState(false);

  // Automation & Multi-Channel Dispatch State
  const [automationForm, setAutomationForm] = useState<AutomationSettings>(
    data.settings?.automation || {
      autoNotifyAdmin: true,
      notifyEmail: 'idrismohamed2521@gmail.com',
      additionalNotifyEmails: [],
      enableEmailAlerts: true,
      notifyWhatsAppNumber: '+234 812 345 6789',
      enableWhatsAppAlerts: true,
      whatsAppGatewayProvider: 'callmebot',
      whatsAppApiKey: '',
      customWebhookUrl: ''
    }
  );
  const [extraEmailInput, setExtraEmailInput] = useState('');
  const [extraEmailError, setExtraEmailError] = useState('');
  const [automationSaved, setAutomationSaved] = useState(false);
  const [testingDispatch, setTestingDispatch] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; message: string } | null>(null);

  // Success Feedback Messages
  const [articleSavedMessage, setArticleSavedMessage] = useState('');
  const [projectSavedMessage, setProjectSavedMessage] = useState('');
  const [globalSuccessMessage, setGlobalSuccessMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  // Keep forms synchronized with live AppContext data
  React.useEffect(() => {
    setFounderForm(data.founder);
  }, [data.founder]);

  React.useEffect(() => {
    setSettingsForm(data.settings);
  }, [data.settings]);

  React.useEffect(() => {
    if (data.settings?.automation) {
      setAutomationForm(data.settings.automation);
    }
  }, [data.settings?.automation]);

  // Honor deep-link query params (?view=admin&tab=...) from email / push notifications
  React.useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const targetTab = params.get('tab');
    if (!targetTab) return;
    const allowed: Record<string, { section: AdminSection; tab: typeof activeAdminTab }> = {
      overview: { section: 'overview', tab: 'overview' },
      affidavits: { section: 'applications', tab: 'affidavits' },
      attestation: { section: 'applications', tab: 'attestation' },
      enquiries: { section: 'applications', tab: 'enquiries' },
      contacts: { section: 'applications', tab: 'contacts' },
      automation: { section: 'settings', tab: 'automation' },
      'welcome-notice': { section: 'welcome-notice', tab: 'welcome-notice' },
      settings: { section: 'settings', tab: 'settings' }
    };
    const match = allowed[targetTab];
    if (match) {
      setAdminSection(match.section);
      setActiveAdminTab(match.tab);
      if (adminUser) {
        window.history.replaceState({}, document.title, window.location.pathname);
      }
    }
  }, [adminUser]);

  // Handle Login (Super Admin passcode OR Sub-Admin email/username + password)
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthenticating(true);
    const res = await adminLogin(password.trim(), adminIdentifier.trim());
    if (!res.success) {
      setAuthError(res.message || 'Incorrect administrator credentials.');
    }
    setAuthenticating(false);
  };

  // 1. If not authenticated, render Clean Administrator Gate
  if (!adminUser) {
    return (
      <div className="min-h-[78vh] bg-[#F4F6FA] dark:bg-[#080B1C] flex items-center justify-center px-4 py-14">
        <div className="bg-white dark:bg-[#101B2B] rounded-xl border border-[#E2E7EF] dark:border-[#1E2E46] max-w-sm w-full p-6 sm:p-8 space-y-6 shadow-xs">
          <div className="text-center space-y-2">
            <div className="w-12 h-12 rounded-xl bg-[#EEF2FF] dark:bg-[#192943] border border-[#DDE2E9] dark:border-[#263A59] text-[#4161ED] dark:text-[#7C96FA] mx-auto flex items-center justify-center">
              <Lock className="w-5 h-5" strokeWidth={1.75} />
            </div>
            <h1 className="text-2xl font-semibold text-[#172033] dark:text-[#D9E3F1] tracking-tight">Administrator Access</h1>
            <p className="text-sm text-[#5B677D] dark:text-[#8FA3BF]">
              Sign in with your administrator credentials to unlock the MenMex workspace.
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-4">
            {authError && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                Email or Username <span className="text-slate-400 font-normal">(optional for Super Admin)</span>
              </label>
              <input
                type="text"
                placeholder="staff@menmexnetwork.site"
                value={adminIdentifier}
                onChange={(e) => setAdminIdentifier(e.target.value)}
                className="w-full min-h-[46px] px-3.5 py-2.5 text-sm bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:outline-hidden focus:border-[#2563EB]"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-[#111827] mb-1.5">
                Administrator Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoFocus
                  placeholder="Enter password..."
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full min-h-[46px] px-3.5 py-2.5 pr-10 text-sm bg-[#EFF6FF]/40 border border-[#E5E7EB] rounded-xl focus:bg-white focus:outline-hidden focus:border-[#2563EB]"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-[#111827] p-1 cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={authenticating || !password}
              className="w-full min-h-[46px] py-2.5 bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white font-bold text-sm rounded-xl transition-opacity hover:opacity-95 cursor-pointer disabled:opacity-50 flex items-center justify-center gap-2"
            >
              {authenticating ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : (
                <>
                  <Lock className="w-4 h-4" />
                  <span>Unlock Dashboard</span>
                </>
              )}
            </button>
          </form>
        </div>
      </div>
    );
  }

  // Enquiries filtering
  const filteredEnquiries = data.enquiries.filter((enq) => {
    const matchStatus = enquiryStatusFilter === 'All' || enq.status === enquiryStatusFilter;
    const query = enquirySearch.toLowerCase();
    const matchQuery = 
      !query ||
      enq.referenceNumber.toLowerCase().includes(query) ||
      enq.fullName.toLowerCase().includes(query) ||
      enq.serviceCategory.toLowerCase().includes(query) ||
      enq.subject.toLowerCase().includes(query);
    return matchStatus && matchQuery;
  });

  // Handle Save Article
  const handleSaveArticle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!articleForm.title || !articleForm.content) return;

    setIsSaving(true);
    try {
      if (editingArticleId) {
        await updateArticle(editingArticleId, articleForm);
        const msg = `Successfully saved! "${articleForm.title}" is updated and live on the front page.`;
        setArticleSavedMessage(msg);
        setGlobalSuccessMessage(msg);
      } else {
        await createArticle(articleForm);
        const msg = `Successfully saved! "${articleForm.title}" is published and live on the front page.`;
        setArticleSavedMessage(msg);
        setGlobalSuccessMessage(msg);
      }
      setTimeout(() => setArticleSavedMessage(''), 5000);
      setTimeout(() => setGlobalSuccessMessage(''), 5000);
      setArticleModalOpen(false);
      setEditingArticleId(null);
    } finally {
      setIsSaving(false);
    }
  };

  // Open Edit Article
  const handleEditArticle = (art: EducationalArticle) => {
    setEditingArticleId(art.id);
    setArticleForm({
      title: art.title,
      category: art.category,
      isOfficialAnnouncement: art.isOfficialAnnouncement,
      officialSource: art.officialSource,
      officialSourceUrl: art.officialSourceUrl,
      readTime: art.readTime,
      excerpt: art.excerpt,
      content: art.content,
      featuredImage: art.featuredImage,
      tags: art.tags
    });
    setArticleModalOpen(true);
  };

  // Handle Save Project
  const handleSaveProject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!projectForm.title || !projectForm.description) return;

    setIsSaving(true);
    try {
      if (editingProjectId) {
        await updateProject(editingProjectId, projectForm);
        const msg = `Successfully saved! "${projectForm.title}" is updated and live on the front page.`;
        setProjectSavedMessage(msg);
        setGlobalSuccessMessage(msg);
      } else {
        await createProject(projectForm);
        const msg = `Successfully saved! "${projectForm.title}" is created and live on the front page.`;
        setProjectSavedMessage(msg);
        setGlobalSuccessMessage(msg);
      }
      setTimeout(() => setProjectSavedMessage(''), 5000);
      setTimeout(() => setGlobalSuccessMessage(''), 5000);
      setProjectModalOpen(false);
      setEditingProjectId(null);
    } finally {
      setIsSaving(false);
    }
  };

  // Open Edit Project
  const handleEditProject = (proj: ProjectItem) => {
    setEditingProjectId(proj.id);
    setProjectForm({
      title: proj.title,
      category: proj.category,
      description: proj.description,
      image: proj.image,
      status: proj.status,
      externalUrl: proj.externalUrl,
      technologies: proj.technologies,
      impactMetric: proj.impactMetric
    });
    setProjectModalOpen(true);
  };

  // Service Editing Handlers
  const handleEditService = (svc: ServiceItem) => {
    setEditingServiceId(svc.id);
    setServiceForm({
      title: svc.title,
      tagline: svc.tagline,
      description: svc.description,
      categoryName: svc.categoryName,
      isActive: svc.isActive,
      features: [...svc.features]
    });
    setFeaturesInput(svc.features.join('\n'));
    setServiceModalOpen(true);
  };

  const handleSaveService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingServiceId || !serviceForm.title) return;
    setIsSaving(true);
    try {
      const parsedFeatures = featuresInput
        .split('\n')
        .map(f => f.trim())
        .filter(Boolean);
      await updateService(editingServiceId, {
        ...serviceForm,
        features: parsedFeatures
      });
      const msg = `Successfully saved! Department "${serviceForm.title}" is updated and live on the front page.`;
      setServiceSavedMessage(msg);
      setGlobalSuccessMessage(msg);
      setTimeout(() => setServiceSavedMessage(''), 5000);
      setTimeout(() => setGlobalSuccessMessage(''), 5000);
      setServiceModalOpen(false);
      setEditingServiceId(null);
    } finally {
      setIsSaving(false);
    }
  };

  // Save Founder
  const handleSaveFounder = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await updateFounder(founderForm);
      setFounderSaved(true);
      setGlobalSuccessMessage('Successfully saved! Founder profile and executive photo updated.');
      setTimeout(() => setFounderSaved(false), 4000);
      setTimeout(() => setGlobalSuccessMessage(''), 4000);
    } finally {
      setIsSaving(false);
    }
  };

  // Save Settings
  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      await Promise.all([
        updateSettings(settingsForm),
        updateFounder({ socialLinks: founderForm.socialLinks })
      ]);
      setSettingsSaved(true);
      setGlobalSuccessMessage('Successfully saved! Footer contact details, social links, announcements & SEO updated.');
      setTimeout(() => setSettingsSaved(false), 4000);
      setTimeout(() => setGlobalSuccessMessage(''), 4000);
    } finally {
      setIsSaving(false);
    }
  };

  // Save Automation Settings
  const handleSaveAutomation = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    try {
      const ok = await updateAutomationSettings(automationForm);
      if (!ok) {
        setTestResult({ success: false, message: 'Failed to save automation settings. Please sign in again and retry.' });
        return;
      }
      setAutomationSaved(true);
      setGlobalSuccessMessage('Successfully saved! Automated email, phone alarm & WhatsApp dispatch preferences are live.');
      setTimeout(() => setAutomationSaved(false), 4000);
      setTimeout(() => setGlobalSuccessMessage(''), 4000);
    } finally {
      setIsSaving(false);
    }
  };

  // Trigger Multi-Channel Test Dispatch
  const handleTestDispatch = async () => {
    setTestingDispatch(true);
    setTestResult(null);
    try {
      const res = await testNotificationDispatch('Live test notification from MENMEX DIGITAL SOLUTION TEAM.');
      setTestResult({
        success: res.success,
        message: res.message || 'Automated multi-channel test alert dispatched successfully.'
      });
      if (res.success) {
        setGlobalSuccessMessage('Test notification dispatched! Check your email inbox, phone alarm status, and live dispatch log table.');
        setTimeout(() => setGlobalSuccessMessage(''), 5000);
      }
    } catch (err: any) {
      setTestResult({
        success: false,
        message: err.message || 'Failed to dispatch test notification.'
      });
    } finally {
      setTestingDispatch(false);
    }
  };

  const allAdminSections: {
    id: AdminSection;
    label: string;
    icon: React.ComponentType<{ className?: string; strokeWidth?: number }>;
    visible: boolean;
  }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard, visible: true },
    { id: 'applications', label: 'Applications', icon: FileText, visible: hasPerm('manage_applications') },
    { id: 'status-messages', label: 'Status Messages', icon: MessageCircle, visible: hasPerm('manage_applications') || hasPerm('site_settings') },
    { id: 'users', label: 'Users', icon: Users, visible: hasPerm('manage_users') || isSuperAdmin },
    { id: 'services', label: 'Services', icon: Briefcase, visible: hasPerm('manage_services') || hasPerm('manage_documents') || hasPerm('manage_content') },
    { id: 'payments', label: 'Payments', icon: CreditCard, visible: hasPerm('manage_payments') },
    { id: 'documents', label: 'Documents', icon: FileCheck2, visible: hasPerm('manage_documents') },
    { id: 'welcome-notice', label: 'Welcome Notice', icon: Megaphone, visible: hasPerm('site_settings') || hasPerm('manage_content') },
    { id: 'settings', label: 'Settings', icon: Settings, visible: hasPerm('site_settings') || hasPerm('manage_content') || hasPerm('manage_automation') },
    { id: 'admins', label: 'Admins', icon: ShieldCheck, visible: isSuperAdmin }
  ];
  const adminSections = allAdminSections.filter((s) => s.visible);

  return (
    <div className="app-shell-root min-h-screen bg-[#F4F6FA] dark:bg-[#080B1C] text-[#172033] dark:text-[#D9E3F1] flex flex-col transition-colors duration-200">
      {/* Live In-App Siren & Banner Watcher for New Applications */}
      <AdminLiveAlarmWatcher
        onOpenTab={(tab) => {
          if (tab === 'automation') {
            setAdminSection('settings');
          } else {
            setAdminSection('applications');
          }
          setActiveAdminTab(tab);
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }}
      />

      {/* Global Success Notification Toast */}
      {globalSuccessMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-5 right-5 z-50 flex items-center gap-3 bg-white dark:bg-[#101B2B] text-[#172033] dark:text-[#D9E3F1] px-5 py-3.5 rounded-xl shadow-xl border border-emerald-300 dark:border-emerald-700 max-w-md"
        >
          <div className="w-8 h-8 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
            <CheckCircle2 className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0 pr-1">
            <div className="text-xs font-semibold text-[#172033] dark:text-[#D9E3F1]">Saved to Database</div>
            <p className="text-xs text-[#5B677D] dark:text-[#8FA3BF] truncate">{globalSuccessMessage}</p>
          </div>
          <button
            type="button"
            onClick={() => setGlobalSuccessMessage('')}
            className="text-[#5B677D] dark:text-[#8FA3BF] hover:text-[#172033] dark:hover:text-[#D9E3F1] p-1 cursor-pointer"
            aria-label="Dismiss notification"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Institutional Blue Admin Header */}
      <header className="portal-header sticky top-0 z-30 h-16 px-4 sm:px-6 flex items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          {/* Mobile Drawer Trigger */}
          <button
            type="button"
            onClick={() => setAdminMobileDrawerOpen(true)}
            className="lg:hidden min-w-[40px] min-h-[40px] rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer shrink-0"
            aria-label="Open admin navigation"
          >
            <Menu className="w-5 h-5" strokeWidth={1.75} />
          </button>

          {/* Desktop Sidebar Collapse Toggle */}
          <button
            type="button"
            onClick={() => setAdminSidebarCollapsed((prev) => !prev)}
            className="hidden lg:inline-flex min-w-[38px] min-h-[38px] rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 text-white items-center justify-center cursor-pointer shrink-0 transition-colors"
            aria-label={adminSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={adminSidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {adminSidebarCollapsed ? (
              <PanelLeftOpen className="w-[18px] h-[18px]" strokeWidth={1.75} />
            ) : (
              <PanelLeftClose className="w-[18px] h-[18px]" strokeWidth={1.75} />
            )}
          </button>

          {data?.settings?.logoUrl ? (
            <img
              src={data.settings.logoUrl}
              alt="MenMex Logo"
              className="w-9 h-9 rounded-lg object-contain bg-white p-1 shrink-0"
            />
          ) : (
            <div className="w-9 h-9 rounded-lg bg-white/15 border border-white/25 text-white font-semibold flex items-center justify-center text-sm shrink-0">
              M
            </div>
          )}
          <div className="min-w-0 leading-tight">
            <div className="flex items-center gap-1.5">
              <span className="font-semibold text-[15px] text-white truncate">
                MenMex Admin Console
              </span>
              <VerifiedBadge size="xs" />
            </div>
            <p className="text-[11px] text-white/75 truncate">
              Signed in as {adminUser.name}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <ThemeSwitcher compact onHeader />
          <button
            type="button"
            onClick={() => setActiveTab('home')}
            className="min-h-[38px] px-3 py-1.5 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 text-sm font-medium text-white flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <Home className="w-4 h-4" strokeWidth={1.75} />
            <span className="hidden sm:inline">Public Site</span>
          </button>

          {isSuperAdmin && (
            <button
              type="button"
              onClick={async () => {
                await resetToInitialData();
                setGlobalSuccessMessage('Initial MenMex database seed restored.');
                setTimeout(() => setGlobalSuccessMessage(''), 4000);
              }}
              className="min-h-[38px] px-3 py-1.5 rounded-lg border border-white/20 bg-white/10 hover:bg-white/20 text-sm font-medium text-white hidden md:flex items-center gap-1.5 cursor-pointer transition-colors"
              title="Restore Initial Seed"
            >
              <RotateCcw className="w-4 h-4" strokeWidth={1.75} />
              <span>Reset Seed</span>
            </button>
          )}

          <button
            type="button"
            onClick={adminLogout}
            className="min-h-[38px] px-3 py-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-600 text-white border border-white/15 text-sm font-medium flex items-center gap-1.5 cursor-pointer transition-colors"
          >
            <LogOut className="w-4 h-4" strokeWidth={1.75} />
            <span className="hidden sm:inline">Sign Out</span>
          </button>
        </div>
      </header>

      {/* Mobile Slide-In Admin Navigation Drawer */}
      <div
        className={`lg:hidden fixed inset-0 z-50 transition-opacity duration-200 ${
          adminMobileDrawerOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        aria-hidden={!adminMobileDrawerOpen}
      >
        <div
          className="absolute inset-0 bg-[#080B1C]/60 backdrop-blur-[2px]"
          onClick={() => setAdminMobileDrawerOpen(false)}
        />
        <aside
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigation menu"
          className={`portal-sidebar-keep absolute top-0 left-0 bottom-0 w-72 max-w-[85vw] bg-white dark:bg-[#0C1424] border-r border-[#E2E7EF] dark:border-[#1E2E46] shadow-xl flex flex-col transition-transform duration-200 ease-out ${
            adminMobileDrawerOpen ? 'translate-x-0' : '-translate-x-full'
          }`}
        >
          <div className="h-16 px-4 portal-header flex items-center justify-between shrink-0">
            <span className="text-[15px] font-semibold text-white truncate">
              Admin Menu
            </span>
            <button
              type="button"
              onClick={() => setAdminMobileDrawerOpen(false)}
              className="min-w-[38px] min-h-[38px] rounded-lg hover:bg-white/15 text-white flex items-center justify-center cursor-pointer"
              aria-label="Close admin menu"
            >
              <X className="w-5 h-5" strokeWidth={1.75} />
            </button>
          </div>
          <nav className="flex-1 overflow-y-auto p-3 space-y-1">
            {adminSections.map((sec) => {
              const Icon = sec.icon;
              const active = adminSection === sec.id;
              return (
                <button
                  type="button"
                  key={sec.id}
                  onClick={() => {
                    selectAdminSection(sec.id);
                    setAdminMobileDrawerOpen(false);
                  }}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-lg text-[15px] font-medium flex items-center gap-3 transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#4161ED] text-white'
                      : 'text-[#172033] dark:text-[#D9E3F1] hover:bg-[#F4F6FA] dark:hover:bg-[#192943]'
                  }`}
                >
                  <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
                  <span className="flex-1 text-left truncate">{sec.label}</span>
                  {sec.id === 'users' && registeredUsersCount !== null && (
                    <span
                      className={`px-2 py-0.5 rounded-md text-xs font-semibold font-mono-nums ${
                        active ? 'bg-white/20 text-white' : 'bg-[#EEF2FF] dark:bg-[#192943] text-[#4161ED] dark:text-[#7C96FA]'
                      }`}
                    >
                      {registeredUsersCount.toLocaleString()}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
          <div className="p-3 border-t border-[#E2E7EF] dark:border-[#1E2E46] shrink-0">
            <button
              type="button"
              onClick={() => {
                setAdminMobileDrawerOpen(false);
                adminLogout();
              }}
              className="w-full min-h-[42px] px-4 rounded-lg border border-[#DDE2E9] dark:border-[#1E2E46] text-rose-600 text-sm font-medium flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogOut className="w-4 h-4" strokeWidth={1.75} />
              <span>Sign Out</span>
            </button>
          </div>
        </aside>
      </div>

      {/* Collapsible Desktop Sidebar + Main Workspace */}
      <div className="flex-1 flex w-full">
        <aside
          className={`portal-sidebar-keep hidden lg:flex shrink-0 flex-col bg-white dark:bg-[#0C1424] border-r border-[#E2E7EF] dark:border-[#1E2E46] py-4 space-y-1 transition-[width] duration-200 ease-out sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto ${
            adminSidebarCollapsed ? 'w-[76px] px-2.5' : 'w-64 px-3.5'
          }`}
        >
          {adminSections.map((sec) => {
            const Icon = sec.icon;
            const active = adminSection === sec.id;
            return (
              <button
                type="button"
                key={sec.id}
                title={adminSidebarCollapsed ? sec.label : undefined}
                onClick={() => selectAdminSection(sec.id)}
                className={`w-full min-h-[44px] rounded-lg text-[15px] font-medium flex items-center transition-colors cursor-pointer ${
                  adminSidebarCollapsed ? 'justify-center px-2' : 'gap-3 px-3.5'
                } ${
                  active
                    ? 'bg-[#4161ED] text-white'
                    : 'text-[#5B677D] dark:text-[#8FA3BF] hover:bg-[#F4F6FA] dark:hover:bg-[#192943] hover:text-[#172033] dark:hover:text-[#D9E3F1]'
                }`}
              >
                <Icon className="w-[18px] h-[18px] shrink-0" strokeWidth={1.75} />
                {!adminSidebarCollapsed && (
                  <>
                    <span className="flex-1 text-left truncate">{sec.label}</span>
                    {sec.id === 'users' && registeredUsersCount !== null && (
                      <span
                        className={`px-2 py-0.5 rounded-md text-xs font-semibold font-mono-nums ${
                          active ? 'bg-white/20 text-white' : 'bg-[#EEF2FF] dark:bg-[#192943] text-[#4161ED] dark:text-[#7C96FA]'
                        }`}
                      >
                        {registeredUsersCount.toLocaleString()}
                      </span>
                    )}
                  </>
                )}
              </button>
            );
          })}
        </aside>

        {/* Main Content Canvas */}
        <div className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 space-y-6 max-w-7xl mx-auto w-full">
          {/* Sub-section context pills for multi-tool sections */}
          {adminSection === 'applications' && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveAdminTab('all-applications')}
                className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  activeAdminTab === 'all-applications'
                    ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                    : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
                }`}
              >
                All Applications (Unified)
              </button>
              <button
                type="button"
                onClick={() => setActiveAdminTab('attestation')}
                className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  activeAdminTab === 'attestation'
                    ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                    : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
                }`}
              >
                Attestation Applications
              </button>
              <button
                type="button"
                onClick={() => setActiveAdminTab('affidavits')}
                className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  activeAdminTab === 'affidavits'
                    ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                    : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
                }`}
              >
                Universal Service Applications
              </button>
              <button
                type="button"
                onClick={() => setActiveAdminTab('enquiries')}
                className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  activeAdminTab === 'enquiries'
                    ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                    : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
                }`}
              >
                Consultancy Enquiries ({data.enquiries.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveAdminTab('contacts')}
                className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  activeAdminTab === 'contacts'
                    ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                    : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
                }`}
              >
                Contact Messages ({data.contacts.length})
              </button>
            </div>
          )}

          {activeAdminTab === 'all-applications' && (
            <AdminUnifiedApplicationsPanel
              onOpenTab={(tab) => {
                setActiveAdminTab(tab);
                window.scrollTo({ top: 0, behavior: 'smooth' });
              }}
            />
          )}

          {adminSection === 'users' && (
            <div className="flex flex-wrap gap-2">
              {hasPerm('manage_users') && (
                <button
                  type="button"
                  onClick={() => setActiveAdminTab('attestation-users')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    activeAdminTab === 'attestation-users'
                      ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                      : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
                  }`}
                >
                  Registered Student Accounts{registeredUsersCount !== null ? ` (${registeredUsersCount.toLocaleString()})` : ''}
                </button>
              )}
              {hasPerm('manage_applications') && (
                <button
                  type="button"
                  onClick={() => setActiveAdminTab('contacts')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    activeAdminTab === 'contacts'
                      ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                      : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
                  }`}
                >
                  Contact Messages ({data.contacts.length})
                </button>
              )}
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => setActiveAdminTab('security')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    activeAdminTab === 'security'
                      ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                      : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
                  }`}
                >
                  Admin Password
                </button>
              )}
            </div>
          )}

          {adminSection === 'services' && (
            <div className="flex flex-wrap gap-2">
              {hasPerm('manage_services') && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveAdminTab('affidavit-catalog')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      activeAdminTab === 'affidavit-catalog'
                        ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                        : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
                    }`}
                  >
                    Universal Service Builder
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveAdminTab('document-catalog')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      activeAdminTab === 'document-catalog'
                        ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                        : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
                    }`}
                  >
                    Document Categories &amp; Services
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveAdminTab('attestation-service')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      activeAdminTab === 'attestation-service'
                        ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                        : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
                    }`}
                  >
                    Attestation Fee &amp; Settings
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveAdminTab('services')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      activeAdminTab === 'services'
                        ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                        : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
                    }`}
                  >
                    8 Service Departments ({data.services.length})
                  </button>
                </>
              )}
              {(hasPerm('manage_documents') || hasPerm('manage_services')) && (
                <button
                  type="button"
                  onClick={() => setActiveAdminTab('document-templates')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    activeAdminTab === 'document-templates'
                      ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                      : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
                  }`}
                >
                  Document Templates (PDF)
                </button>
              )}
              {hasPerm('manage_content') && (
                <>
                  <button
                    type="button"
                    onClick={() => setActiveAdminTab('articles')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      activeAdminTab === 'articles'
                        ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                        : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
                    }`}
                  >
                    Educational Bulletins ({data.articles.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveAdminTab('projects')}
                    className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                      activeAdminTab === 'projects'
                        ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                        : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
                    }`}
                  >
                    Projects ({data.projects.length})
                  </button>
                </>
              )}
            </div>
          )}

          {adminSection === 'documents' && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setActiveAdminTab('attestation-documents')}
                className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  activeAdminTab === 'attestation-documents'
                    ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                    : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
                }`}
              >
                Generated Attestation PDFs
              </button>
              <button
                type="button"
                onClick={() => setActiveAdminTab('announcements')}
                className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                  activeAdminTab === 'announcements'
                    ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                    : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
                }`}
              >
                Hero & Announcements
              </button>
            </div>
          )}

          {adminSection === 'settings' && (
            <div className="flex flex-wrap gap-2">
              {hasPerm('site_settings') && (
                <button
                  type="button"
                  onClick={() => setActiveAdminTab('settings')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    activeAdminTab === 'settings'
                      ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                      : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
                  }`}
                >
                  Site &amp; SEO Settings
                </button>
              )}
              {hasPerm('manage_content') && (
                <button
                  type="button"
                  onClick={() => setActiveAdminTab('founder')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    activeAdminTab === 'founder'
                      ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                      : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
                  }`}
                >
                  Founder Profile
                </button>
              )}
              {hasPerm('manage_automation') && (
                <button
                  type="button"
                  onClick={() => setActiveAdminTab('automation')}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    activeAdminTab === 'automation'
                      ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                      : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
                  }`}
                >
                  Email Automation &amp; Alerts
                </button>
              )}
              {(hasPerm('site_settings') || hasPerm('manage_content')) && (
                <button
                  type="button"
                  onClick={() => {
                    setAdminSection('welcome-notice');
                    setActiveAdminTab('welcome-notice');
                  }}
                  className={`px-4 py-2 rounded-xl text-xs font-bold cursor-pointer ${
                    activeAdminTab === 'welcome-notice'
                      ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                      : 'bg-white border border-[#E5E7EB] text-[#111827] hover:bg-[#EFF6FF]'
                  }`}
                >
                  Welcome Notice Management
                </button>
              )}
            </div>
          )}

          {activeAdminTab === 'welcome-notice' && (hasPerm('site_settings') || hasPerm('manage_content')) && (
            <AdminWelcomeNoticePanel />
          )}

          {adminSection === 'status-messages' && (hasPerm('manage_applications') || hasPerm('site_settings')) && (
            <AdminStatusMessagesPanel />
          )}

          {adminSection === 'admins' && isSuperAdmin && <AdminAccountsPanel />}

          {/* ================= OVERVIEW SECTION ================= */}
          {adminSection === 'overview' && (
            <div className="space-y-6">
              <div className="rounded-3xl bg-gradient-to-br from-[#EFF6FF] to-white border border-[#E5E7EB] p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-bold text-[#2563EB] uppercase tracking-wider">
                    Administrator Overview
                  </span>
                  <h1 className="text-xl sm:text-2xl font-extrabold text-[#111827] mt-1">
                    MenMex Platform Control Center
                  </h1>
                  <p className="text-xs sm:text-sm text-slate-600 mt-1">
                    Review attestation letters, adjust fees, manage student accounts, and update platform services.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => selectAdminSection('applications')}
                  className="min-h-[44px] px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white text-xs sm:text-sm font-bold inline-flex items-center gap-2 cursor-pointer self-start sm:self-center"
                >
                  <span>Review Applications</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>

              <div className={`grid grid-cols-2 gap-4 ${canViewUsers ? 'sm:grid-cols-3 lg:grid-cols-5' : 'lg:grid-cols-4'}`}>
                {canViewUsers && (
                  <button
                    type="button"
                    onClick={() => selectAdminSection('users')}
                    className="bg-white rounded-2xl border border-[#E5E7EB] hover:border-[#38BDF8] hover:bg-[#EFF6FF]/40 transition-colors p-5 text-left cursor-pointer"
                  >
                    <div className="text-xs font-semibold text-slate-500">Registered Users</div>
                    <div className="text-2xl font-extrabold text-[#2563EB] font-mono-nums mt-1">
                      {registeredUsersCount === null ? '—' : registeredUsersCount.toLocaleString()}
                    </div>
                  </button>
                )}
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5">
                  <div className="text-xs font-semibold text-slate-500">Website Visits</div>
                  <div className="text-2xl font-extrabold text-[#2563EB] font-mono-nums mt-1">
                    {(data?.settings?.websiteViews ?? 1428).toLocaleString()}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5">
                  <div className="text-xs font-semibold text-slate-500">Consultancy Tickets</div>
                  <div className="text-2xl font-extrabold text-[#111827] font-mono-nums mt-1">
                    {data.enquiries.length}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5">
                  <div className="text-xs font-semibold text-slate-500">Service Departments</div>
                  <div className="text-2xl font-extrabold text-[#111827] font-mono-nums mt-1">
                    {data.services.length}
                  </div>
                </div>
                <div className="bg-white rounded-2xl border border-[#E5E7EB] p-5">
                  <div className="text-xs font-semibold text-slate-500">Published Updates</div>
                  <div className="text-2xl font-extrabold text-[#111827] font-mono-nums mt-1">
                    {data.articles.length}
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {[
                  {
                    title: 'Parent Attestation Queue',
                    desc: 'Inspect submitted letters, request corrections, or approve and generate A4 PDFs.',
                    section: 'applications' as AdminSection,
                    cta: 'Open Applications',
                    visible: hasPerm('manage_applications')
                  },
                  {
                    title: 'Fee & Service Configuration',
                    desc: 'Update the attestation processing fee, SLA minutes, or edit 8 departments.',
                    section: 'services' as AdminSection,
                    cta: 'Manage Services',
                    visible: hasPerm('manage_services') || hasPerm('manage_content')
                  },
                  {
                    title: 'Payments & Student Users',
                    desc: 'Audit verified Paystack transactions and view registered student profiles.',
                    section: 'payments' as AdminSection,
                    cta: 'View Payments',
                    visible: hasPerm('manage_payments')
                  },
                  {
                    title: 'Admins & Permissions',
                    desc: 'Create sub-admin logins and control exactly what each team member can manage.',
                    section: 'admins' as AdminSection,
                    cta: 'Manage Admins',
                    visible: isSuperAdmin
                  }
                ].filter((card) => card.visible).map((card) => (
                  <div key={card.title} className="bg-white rounded-2xl border border-[#E5E7EB] p-5 flex flex-col justify-between gap-4">
                    <div>
                      <h3 className="text-sm font-bold text-[#111827]">{card.title}</h3>
                      <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{card.desc}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => selectAdminSection(card.section)}
                      className="min-h-[40px] px-4 py-2 rounded-xl bg-[#EFF6FF] hover:bg-blue-100/70 text-[#2563EB] text-xs font-bold inline-flex items-center justify-between cursor-pointer"
                    >
                      <span>{card.cta}</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ================= ATTESTATION MANAGEMENT SUB-VIEWS ================= */}
          {adminSection !== 'overview' && activeAdminTab === 'attestation' && (
            <AdminAttestationPanel controlledSubView="applications" hideInternalNav />
          )}
          {adminSection !== 'overview' && activeAdminTab === 'attestation-users' && (
            <AdminAttestationPanel
              controlledSubView="users"
              hideInternalNav
              onUsersCountChange={setRegisteredUsersCount}
            />
          )}
          {adminSection !== 'overview' && activeAdminTab === 'attestation-service' && (
            <AdminAttestationPanel controlledSubView="service" hideInternalNav />
          )}
          {adminSection !== 'overview' && activeAdminTab === 'attestation-payments' && (
            <AdminAttestationPanel controlledSubView="payments" hideInternalNav />
          )}
          {adminSection !== 'overview' && activeAdminTab === 'attestation-documents' && (
            <AdminAttestationPanel controlledSubView="documents" hideInternalNav />
          )}
          {adminSection !== 'overview' && activeAdminTab === 'affidavits' && (
            <AdminAffidavitPanel initialTab="applications" />
          )}
          {adminSection !== 'overview' && activeAdminTab === 'affidavit-catalog' && (
            <AdminAffidavitPanel initialTab="catalogue" />
          )}
          {adminSection !== 'overview' && activeAdminTab === 'document-templates' && (
            <AdminDocumentTemplatesPanel />
          )}
          {adminSection !== 'overview' && activeAdminTab === 'document-catalog' && (
            <AdminDocumentCatalogManager />
          )}

        {/* ================= SECTION 1: CONSULTANCY ENQUIRIES ================= */}
        {activeAdminTab === 'enquiries' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Consultancy Enquiries Management</h2>
                <p className="text-xs text-slate-500">
                  Review incoming requests, update workflow statuses, add internal notes, or reply on WhatsApp.
                </p>
              </div>

              {/* Status Filters */}
              <div className="flex flex-wrap items-center gap-1.5">
                {['All', 'New', 'Under Review', 'In Progress', 'Resolved', 'Closed'].map((st) => (
                  <button
                    key={st}
                    onClick={() => setEnquiryStatusFilter(st)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer transition-colors ${
                      enquiryStatusFilter === st
                        ? 'bg-gradient-to-r from-[#38BDF8] to-[#2563EB] text-white'
                        : 'bg-white text-slate-600 hover:bg-[#EFF6FF] border border-[#E5E7EB]'
                    }`}
                  >
                    {st}
                  </button>
                ))}
              </div>
            </div>

            {/* Search Input */}
            <div className="relative max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                placeholder="Search by ref number, applicant name, or category..."
                value={enquirySearch}
                onChange={(e) => setEnquirySearch(e.target.value)}
                className="w-full pl-9 pr-4 py-2 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-sky-500"
              />
            </div>

            {/* Mobile View: Cards */}
            <div className="block sm:hidden space-y-3">
              {filteredEnquiries.length === 0 ? (
                <div className="bg-white p-6 rounded-xl border border-slate-200 text-center text-slate-400 text-xs">
                  No enquiries found matching criteria.
                </div>
              ) : (
                filteredEnquiries.map((enq) => (
                  <div key={enq.id} className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono font-bold text-slate-900 text-xs">{enq.referenceNumber}</span>
                      <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                        enq.status === 'Resolved' 
                          ? 'bg-emerald-100 text-emerald-800' 
                          : enq.status === 'In Progress' 
                          ? 'bg-blue-100 text-blue-800' 
                          : enq.status === 'Under Review' 
                          ? 'bg-sky-100 text-sky-800' 
                          : enq.status === 'Closed'
                          ? 'bg-slate-100 text-slate-600'
                          : 'bg-rose-100 text-rose-800'
                      }`}>
                        {enq.status}
                      </span>
                    </div>
                    <div>
                      <span className="font-semibold text-slate-900 text-xs block">{enq.fullName}</span>
                      <span className="text-[11px] text-slate-500 font-mono block">{enq.whatsappNumber}</span>
                    </div>
                    <div className="text-[11px] text-sky-700 font-medium">
                      {enq.serviceCategory}
                    </div>
                    <p className="text-xs text-slate-700 line-clamp-2">
                      {enq.subject}
                    </p>
                    <div className="pt-2 border-t border-slate-100 flex items-center justify-between">
                      <span className="text-[10px] text-slate-400">{enq.submittedAt}</span>
                      <button
                        onClick={() => {
                          setSelectedEnquiry(enq);
                          setEditingStatus(enq.status);
                          setEditingNotes(enq.adminNotes || '');
                        }}
                        className="px-3 py-1.5 bg-gradient-to-r from-[#38BDF8] to-[#2563EB] hover:opacity-95 text-white rounded-xl text-xs font-semibold cursor-pointer"
                      >
                        Manage
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Desktop View: Full Table */}
            <div className="hidden sm:block bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs text-slate-700">
                  <thead className="bg-slate-50 border-b border-slate-200 text-slate-500 uppercase tracking-wider font-semibold text-[10px]">
                    <tr>
                      <th className="py-3 px-4">Ref Number</th>
                      <th className="py-3 px-4">Applicant / WhatsApp</th>
                      <th className="py-3 px-4">Department Category</th>
                      <th className="py-3 px-4">Subject</th>
                      <th className="py-3 px-4">Submitted</th>
                      <th className="py-3 px-4">Status</th>
                      <th className="py-3 px-4 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredEnquiries.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="py-8 text-center text-slate-400">
                          No enquiries found matching criteria.
                        </td>
                      </tr>
                    ) : (
                      filteredEnquiries.map((enq) => (
                        <tr key={enq.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-3 px-4 font-mono font-bold text-slate-900">
                            {enq.referenceNumber}
                          </td>
                          <td className="py-3 px-4">
                            <span className="font-semibold block text-slate-900">{enq.fullName}</span>
                            <span className="text-[11px] text-slate-500 font-mono">{enq.whatsappNumber}</span>
                          </td>
                          <td className="py-3 px-4 text-slate-700">
                            {enq.serviceCategory}
                          </td>
                          <td className="py-3 px-4 text-slate-800 max-w-xs truncate" title={enq.subject}>
                            {enq.subject}
                          </td>
                          <td className="py-3 px-4 text-slate-500 whitespace-nowrap">
                            {enq.submittedAt}
                          </td>
                          <td className="py-3 px-4">
                            <span className={`px-2 py-0.5 rounded text-[10px] font-semibold ${
                              enq.status === 'Resolved' 
                                ? 'bg-emerald-100 text-emerald-800' 
                                : enq.status === 'In Progress' 
                                ? 'bg-blue-100 text-blue-800' 
                                : enq.status === 'Under Review' 
                                ? 'bg-sky-100 text-sky-800' 
                                : enq.status === 'Closed'
                                ? 'bg-slate-100 text-slate-600'
                                : 'bg-rose-100 text-rose-800'
                            }`}>
                              {enq.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <button
                              onClick={() => {
                                setSelectedEnquiry(enq);
                                setEditingStatus(enq.status);
                                setEditingNotes(enq.adminNotes || '');
                              }}
                              className="px-3 py-1 bg-slate-900 hover:bg-slate-800 text-white rounded text-[11px] font-medium cursor-pointer transition-colors"
                            >
                              Manage Request
                            </button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Selected Enquiry Detail Drawer / Modal */}
            {selectedEnquiry && (
              <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full border border-slate-200 overflow-hidden text-slate-800">
                  <div className="bg-[#EFF6FF] text-[#111827] p-5 flex items-center justify-between border-b border-sky-200/70">
                    <div>
                      <span className="text-[#2563EB] font-mono text-xs font-bold block">
                        {selectedEnquiry.referenceNumber}
                      </span>
                      <h3 className="text-base font-bold text-[#111827] mt-0.5">
                        {selectedEnquiry.subject}
                      </h3>
                    </div>
                    <button
                      onClick={() => setSelectedEnquiry(null)}
                      className="text-slate-500 hover:text-[#111827] p-1 cursor-pointer"
                    >
                      ✕
                    </button>
                  </div>

                  <div className="p-6 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
                    
                    <div className="grid grid-cols-2 gap-4 bg-slate-50 p-3.5 rounded-lg border border-slate-200">
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">Applicant Name</span>
                        <span className="font-semibold text-slate-900 text-sm">{selectedEnquiry.fullName}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">WhatsApp / Phone</span>
                        <span className="font-semibold text-slate-900 text-sm font-mono">{selectedEnquiry.whatsappNumber}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">Email Address</span>
                        <span className="text-slate-700">{selectedEnquiry.email || 'None Provided'}</span>
                      </div>
                      <div>
                        <span className="text-slate-400 block text-[10px] uppercase font-bold">Service Category</span>
                        <span className="font-semibold text-sky-700">{selectedEnquiry.serviceCategory}</span>
                      </div>
                    </div>

                    <div>
                      <span className="text-slate-400 block text-[10px] uppercase font-bold mb-1">Detailed Description of Request</span>
                      <div className="bg-slate-50 p-3.5 rounded-lg border border-slate-200 leading-relaxed text-slate-800 whitespace-pre-wrap">
                        {selectedEnquiry.description}
                      </div>
                    </div>

                    {/* Status updater */}
                    <div className="pt-2 border-t border-slate-200">
                      <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Update Request Status
                      </label>
                      <select
                        value={editingStatus}
                        onChange={(e) => setEditingStatus(e.target.value as EnquiryStatus)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                      >
                        <option value="New">New</option>
                        <option value="Under Review">Under Review</option>
                        <option value="In Progress">In Progress</option>
                        <option value="Resolved">Resolved</option>
                        <option value="Closed">Closed</option>
                      </select>
                    </div>

                    {/* Advisor Notes */}
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                        Internal Advisor Notes (Visible to applicant during status tracking)
                      </label>
                      <textarea
                        rows={3}
                        value={editingNotes}
                        onChange={(e) => setEditingNotes(e.target.value)}
                        placeholder="Add progress note or next steps for this applicant..."
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>

                  </div>

                  <div className="bg-slate-50 p-4 border-t border-slate-200 flex items-center justify-between gap-3">
                    <a
                      href={`https://wa.me/${selectedEnquiry.whatsappNumber.replace(/[^0-9]/g, '')}?text=Hello%20${encodeURIComponent(selectedEnquiry.fullName)},%20this%20is%20MNX%20DIGITAL%20TEAM%20SOLUTIONS%20Consultancy%20Desk%20regarding%20your%20request%20ref:%20${selectedEnquiry.referenceNumber}.`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3.5 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>Chat on WhatsApp</span>
                    </a>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => setSelectedEnquiry(null)}
                        className="px-3 py-2 bg-white border border-slate-300 text-slate-700 rounded text-xs font-medium cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        onClick={async () => {
                          await updateEnquiryStatus(selectedEnquiry.id, editingStatus, editingNotes);
                          setSelectedEnquiry(null);
                        }}
                        className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white shadow-xs font-bold rounded text-xs cursor-pointer"
                      >
                        Save Status & Notes
                      </button>
                    </div>
                  </div>

                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= SECTION 2: EDUCATIONAL PUBLICATIONS ================= */}
        {activeAdminTab === 'articles' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Educational Publications Manager</h2>
                <p className="text-xs text-slate-500">
                  Publish, modify, or remove educational admission updates, statutory bulletins, and guidance.
                </p>
              </div>

              <button
                onClick={() => {
                  setEditingArticleId(null);
                  setArticleForm({
                    title: '',
                    category: 'JAMB Updates',
                    isOfficialAnnouncement: true,
                    officialSource: 'Joint Admissions and Matriculation Board (JAMB)',
                    officialSourceUrl: 'https://jamb.gov.ng',
                    readTime: '4 min read',
                    excerpt: '',
                    content: '',
                    featuredImage: '',
                    tags: ['Admissions', '2026']
                  });
                  setArticleModalOpen(true);
                }}
                className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white shadow-xs font-bold text-xs rounded-md flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Publish New Article</span>
              </button>
            </div>

            {articleSavedMessage && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 rounded-lg font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{articleSavedMessage}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {data.articles.map((art) => (
                <div key={art.id} className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs flex flex-col justify-between">
                  <div className="p-5 space-y-2.5">
                    <div className="flex items-center justify-between text-[11px] text-slate-500">
                      <span className="font-semibold text-sky-700">{art.category}</span>
                      <span>{art.publishDate}</span>
                    </div>
                    <h3 className="font-bold text-slate-900 text-sm line-clamp-2">
                      {art.title}
                    </h3>
                    <p className="text-xs text-slate-600 line-clamp-3">
                      {art.excerpt}
                    </p>
                    <div className="pt-2 text-[11px] text-slate-400">
                      {art.isOfficialAnnouncement ? (
                        <span className="text-sky-800 font-medium">✓ Verified: {art.officialSource}</span>
                      ) : (
                        <span>General Advisory Guide</span>
                      )}
                    </div>
                  </div>

                  <div className="p-4 bg-slate-50 border-t border-slate-100 flex items-center justify-between text-xs">
                    <button
                      onClick={() => setSelectedArticle(art)}
                      className="text-slate-600 hover:text-slate-900 font-medium flex items-center gap-1 cursor-pointer"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      <span>Preview</span>
                    </button>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleEditArticle(art)}
                        className="p-1.5 text-slate-600 hover:text-sky-700 rounded hover:bg-slate-200 transition-colors cursor-pointer"
                        title="Edit"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={async () => {
                          await deleteArticle(art.id);
                          setArticleSavedMessage(`Article "${art.title}" removed.`);
                          setTimeout(() => setArticleSavedMessage(''), 4000);
                        }}
                        className="p-1.5 text-rose-600 hover:text-rose-800 rounded hover:bg-rose-100 transition-colors cursor-pointer"
                        title="Delete Article"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Article Create/Edit Modal */}
            {articleModalOpen && (
              <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-white rounded-xl shadow-2xl max-w-2xl w-full border border-slate-200 overflow-hidden text-slate-800 my-8">
                  <div className="bg-[#EFF6FF] text-[#111827] p-5 flex items-center justify-between border-b border-sky-200/70">
                    <h3 className="text-base font-bold text-[#111827]">
                      {editingArticleId ? 'Edit Educational Publication' : 'Create New Educational Publication'}
                    </h3>
                    <button onClick={() => setArticleModalOpen(false)} className="text-slate-500 hover:text-[#111827] p-1 cursor-pointer">
                      ✕
                    </button>
                  </div>

                  <form onSubmit={handleSaveArticle} className="p-6 space-y-4 max-h-[75vh] overflow-y-auto text-xs">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Title *</label>
                      <input
                        type="text"
                        required
                        value={articleForm.title}
                        onChange={(e) => setArticleForm({ ...articleForm, title: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Category *</label>
                        <select
                          value={articleForm.category}
                          onChange={(e) => setArticleForm({ ...articleForm, category: e.target.value as any })}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        >
                          <option value="JAMB Updates">JAMB Updates</option>
                          <option value="University Admissions">University Admissions</option>
                          <option value="Polytechnic Admissions">Polytechnic Admissions</option>
                          <option value="College of Education Admissions">College of Education Admissions</option>
                          <option value="Post-UTME and Screening">Post-UTME and Screening</option>
                          <option value="Admission Requirements">Admission Requirements</option>
                          <option value="Registration Guidelines">Registration Guidelines</option>
                          <option value="Scholarships and Opportunities">Scholarships and Opportunities</option>
                          <option value="Academic Announcements">Academic Announcements</option>
                          <option value="Educational News">Educational News</option>
                        </select>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Read Time</label>
                        <input
                          type="text"
                          value={articleForm.readTime}
                          onChange={(e) => setArticleForm({ ...articleForm, readTime: e.target.value })}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        />
                      </div>
                    </div>

                    <div className="p-3 bg-sky-50 rounded-lg border border-sky-200/60 space-y-3">
                      <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-sky-950">
                        <input
                          type="checkbox"
                          checked={articleForm.isOfficialAnnouncement}
                          onChange={(e) => setArticleForm({ ...articleForm, isOfficialAnnouncement: e.target.checked })}
                          className="rounded text-sky-500 focus:ring-sky-500"
                        />
                        <span>Verified Statutory Announcement (Checked against official regulatory gazette)</span>
                      </label>

                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <div>
                          <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Official Source</label>
                          <input
                            type="text"
                            value={articleForm.officialSource}
                            onChange={(e) => setArticleForm({ ...articleForm, officialSource: e.target.value })}
                            placeholder="e.g. JAMB Official Bulletin"
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded text-xs"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Official Source URL</label>
                          <input
                            type="url"
                            value={articleForm.officialSourceUrl}
                            onChange={(e) => setArticleForm({ ...articleForm, officialSourceUrl: e.target.value })}
                            placeholder="https://..."
                            className="w-full px-2.5 py-1.5 bg-white border border-slate-200 rounded text-xs"
                          />
                        </div>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Summary / Excerpt *</label>
                      <textarea
                        rows={2}
                        required
                        value={articleForm.excerpt}
                        onChange={(e) => setArticleForm({ ...articleForm, excerpt: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Full Article Content (Markdown supported) *</label>
                      <textarea
                        rows={8}
                        required
                        value={articleForm.content}
                        onChange={(e) => setArticleForm({ ...articleForm, content: e.target.value })}
                        placeholder="Write article content using ### Headings, bullet points - , and **bold**..."
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
                      />
                    </div>

                    <div>
                      <ImageUploader
                        label="Article Featured Image"
                        aspectRatioLabel="Upload photo from device gallery or camera"
                        currentImage={articleForm.featuredImage}
                        onImageSelected={(img) => setArticleForm({ ...articleForm, featuredImage: img })}
                      />
                    </div>

                    <div className="pt-2 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setArticleModalOpen(false)}
                        className="px-4 py-2 bg-slate-100 text-slate-700 rounded text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSaving}
                        className="px-5 py-2 bg-sky-600 hover:bg-sky-500 text-white shadow-xs rounded text-xs font-bold cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                      >
                        {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>
                          {isSaving 
                            ? 'Saving...' 
                            : (editingArticleId ? 'Save Changes' : 'Publish Publication')}
                        </span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= SECTION 3: PROJECTS ================= */}
        {activeAdminTab === 'projects' && (
          <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-xl font-bold text-slate-900">Projects & Digital Platforms</h2>
                <p className="text-xs text-slate-500">
                  Manage showcased initiatives, CBT engines, school software, and e-commerce platforms.
                </p>
              </div>

              <button
                onClick={() => {
                  setEditingProjectId(null);
                  setProjectForm({
                    title: '',
                    category: 'Educational Technology & Software',
                    description: '',
                    image: '',
                    status: 'Active / Live',
                    externalUrl: '',
                    technologies: ['React', 'Express', 'Tailwind CSS'],
                    impactMetric: ''
                  });
                  setProjectModalOpen(true);
                }}
                className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white shadow-xs font-bold text-xs rounded-md flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>Add New Project</span>
              </button>
            </div>

            {projectSavedMessage && (
              <div className="p-3 bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 rounded-lg font-semibold flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{projectSavedMessage}</span>
              </div>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {data.projects.map((proj) => (
                <div key={proj.id} className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs p-6 space-y-4">
                  <div className="flex items-start justify-between gap-4">
                    <div>
                      <span className="text-[11px] font-bold text-sky-600 uppercase block">{proj.category}</span>
                      <h3 className="text-base font-bold text-slate-900">{proj.title}</h3>
                    </div>
                    <span className="text-[10px] font-mono bg-emerald-50 text-emerald-700 px-2 py-0.5 rounded border border-emerald-200">
                      {proj.status}
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 leading-relaxed">
                    {proj.description}
                  </p>

                  {proj.impactMetric && (
                    <div className="text-[11px] bg-slate-50 p-2.5 rounded border border-slate-200 text-slate-700">
                      <strong>Impact:</strong> {proj.impactMetric}
                    </div>
                  )}

                  <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                    <span className="text-[11px] font-mono text-slate-400">
                      {proj.technologies.join(', ')}
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => handleEditProject(proj)}
                        className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-800 rounded font-medium cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        onClick={async () => {
                          await deleteProject(proj.id);
                          setProjectSavedMessage(`Project "${proj.title}" removed.`);
                          setTimeout(() => setProjectSavedMessage(''), 4000);
                        }}
                        className="px-3 py-1 bg-rose-50 hover:bg-rose-100 text-rose-700 rounded font-medium cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Project Modal */}
            {projectModalOpen && (
              <div className="fixed inset-0 z-50 overflow-y-auto bg-slate-950/70 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-white rounded-xl shadow-2xl max-w-xl w-full border border-slate-200 overflow-hidden text-slate-800 my-8">
                  <div className="bg-[#EFF6FF] text-[#111827] p-5 flex items-center justify-between border-b border-sky-200/70">
                    <h3 className="text-base font-bold text-[#111827]">
                      {editingProjectId ? 'Edit Project' : 'Add New Project'}
                    </h3>
                    <button onClick={() => setProjectModalOpen(false)} className="text-slate-500 hover:text-[#111827] p-1 cursor-pointer">
                      ✕
                    </button>
                  </div>

                  <form onSubmit={handleSaveProject} className="p-6 space-y-4 text-xs">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Project Name *</label>
                      <input
                        type="text"
                        required
                        value={projectForm.title}
                        onChange={(e) => setProjectForm({ ...projectForm, title: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Category</label>
                        <input
                          type="text"
                          value={projectForm.category}
                          onChange={(e) => setProjectForm({ ...projectForm, category: e.target.value })}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Status</label>
                        <select
                          value={projectForm.status}
                          onChange={(e) => setProjectForm({ ...projectForm, status: e.target.value as any })}
                          className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                        >
                          <option value="Active / Live">Active / Live</option>
                          <option value="Completed">Completed</option>
                          <option value="Under Development">Under Development</option>
                        </select>
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Description *</label>
                      <textarea
                        rows={3}
                        required
                        value={projectForm.description}
                        onChange={(e) => setProjectForm({ ...projectForm, description: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Impact Metric</label>
                      <input
                        type="text"
                        placeholder="e.g. Over 8,500 practice exams completed with 99.8% uptime."
                        value={projectForm.impactMetric}
                        onChange={(e) => setProjectForm({ ...projectForm, impactMetric: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>

                    <div>
                      <ImageUploader
                        label="Project Screenshot / Preview Image"
                        aspectRatioLabel="Upload photo from device gallery or camera"
                        currentImage={projectForm.image}
                        onImageSelected={(img) => setProjectForm({ ...projectForm, image: img })}
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">External Link</label>
                      <input
                        type="url"
                        placeholder="https://..."
                        value={projectForm.externalUrl}
                        onChange={(e) => setProjectForm({ ...projectForm, externalUrl: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>

                    <div className="pt-2 flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setProjectModalOpen(false)}
                        className="px-4 py-2 bg-slate-100 text-slate-700 rounded text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSaving}
                        className="px-5 py-2 bg-sky-600 hover:bg-sky-500 text-white shadow-xs rounded text-xs font-bold cursor-pointer disabled:opacity-50 flex items-center gap-1.5"
                      >
                        {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>{isSaving ? 'Saving...' : (editingProjectId ? 'Save Changes' : 'Save Project')}</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= SECTION 4: 8 DEPARTMENTS ================= */}
        {activeAdminTab === 'services' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Business Departments & Services Manager</h2>
              <p className="text-xs text-slate-500">
                Update departmental descriptions, scopes of deliverables, and client groups.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {data.services.map((svc) => (
                <div key={svc.id} className="bg-white rounded-xl border border-slate-200 p-6 space-y-3 flex flex-col justify-between">
                  <div className="space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-bold text-sky-600">
                        Dept {svc.departmentCode} · {svc.categoryName}
                      </span>
                      <span className={`text-[10px] px-2 py-0.5 rounded font-mono ${svc.isActive ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-slate-100 text-slate-700'}`}>
                        {svc.isActive ? 'Active' : 'Disabled'}
                      </span>
                    </div>

                    <h3 className="font-bold text-slate-900 text-base">{svc.title}</h3>
                    <p className="text-xs text-slate-600 italic">"{svc.tagline}"</p>
                    <p className="text-xs text-slate-700 leading-relaxed">{svc.description}</p>

                    <div className="pt-2">
                      <span className="text-[10px] font-bold text-slate-500 uppercase block mb-1">Features:</span>
                      <ul className="text-[11px] text-slate-600 space-y-1">
                        {svc.features.map((f, i) => (
                          <li key={i}>• {f}</li>
                        ))}
                      </ul>
                    </div>
                  </div>

                  <div className="pt-4 mt-4 border-t border-slate-100 flex items-center justify-between">
                    <span className="text-[10px] text-slate-400">
                      Live on front page
                    </span>
                    <button
                      type="button"
                      onClick={() => handleEditService(svc)}
                      className="px-3 py-1.5 bg-sky-50 hover:bg-sky-100 text-sky-700 text-xs font-bold rounded-lg border border-sky-200 flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                      <span>Edit Department</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>

            {/* Edit Service Modal */}
            {serviceModalOpen && (
              <div className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4">
                <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-slate-200 animate-in fade-in zoom-in-95 duration-150 max-h-[90vh] overflow-y-auto">
                  <div className="flex items-center justify-between pb-4 border-b border-slate-100">
                    <h3 className="text-base font-bold text-slate-900">
                      Edit Department / Service
                    </h3>
                    <button
                      onClick={() => setServiceModalOpen(false)}
                      className="text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                    >
                      <X className="w-5 h-5" />
                    </button>
                  </div>

                  <form onSubmit={handleSaveService} className="space-y-4 pt-4 text-xs">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Department Title *</label>
                      <input
                        type="text"
                        required
                        value={serviceForm.title}
                        onChange={(e) => setServiceForm({ ...serviceForm, title: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-semibold"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Tagline</label>
                      <input
                        type="text"
                        value={serviceForm.tagline}
                        onChange={(e) => setServiceForm({ ...serviceForm, tagline: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Category Name</label>
                      <input
                        type="text"
                        value={serviceForm.categoryName}
                        onChange={(e) => setServiceForm({ ...serviceForm, categoryName: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Description</label>
                      <textarea
                        rows={3}
                        value={serviceForm.description}
                        onChange={(e) => setServiceForm({ ...serviceForm, description: e.target.value })}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                      />
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
                        Features / Deliverables (One per line)
                      </label>
                      <textarea
                        rows={4}
                        placeholder="Feature 1&#10;Feature 2&#10;Feature 3"
                        value={featuresInput}
                        onChange={(e) => setFeaturesInput(e.target.value)}
                        className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs font-mono"
                      />
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="checkbox"
                        id="svc-active"
                        checked={serviceForm.isActive ?? true}
                        onChange={(e) => setServiceForm({ ...serviceForm, isActive: e.target.checked })}
                        className="rounded text-sky-600 focus:ring-sky-500"
                      />
                      <label htmlFor="svc-active" className="text-xs font-bold text-slate-700 cursor-pointer">
                        Department Active on Website
                      </label>
                    </div>

                    <div className="pt-3 flex justify-end gap-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setServiceModalOpen(false)}
                        className="px-4 py-2 bg-slate-100 text-slate-700 rounded-lg text-xs font-semibold cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isSaving}
                        className="px-5 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-bold cursor-pointer disabled:opacity-50 flex items-center gap-1.5 shadow-sm"
                      >
                        {isSaving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>{isSaving ? 'Saving...' : 'Save & Publish'}</span>
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= SECTION 5: FOUNDER PROFILE ================= */}
        {activeAdminTab === 'founder' && (
          <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 max-w-3xl space-y-6">
            <div>
              <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                <span>Founder Profile Editor</span>
                <VerifiedBadge size="sm" />
              </h2>
              <p className="text-xs text-slate-500">
                Update Isaiah — MENMEX DIGITAL SOLUTION TEAM biography, title, expertise, and social channels.
              </p>
            </div>

            {/* Blue Tick Verification Status & Google Business Card */}
            <div className="space-y-3">
              <div className="p-4 rounded-2xl bg-[#EFF6FF] border border-sky-200 text-[#111827] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="flex items-center gap-3.5">
                  <div className="w-11 h-11 rounded-2xl bg-white border border-sky-200 flex items-center justify-center shrink-0">
                    <VerifiedBadge size="lg" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-bold text-[#111827]">{founderForm.name}</span>
                      <VerifiedBadge size="sm" />
                      <span className="text-[10px] font-bold text-[#2563EB] bg-white px-2 py-0.5 rounded-lg border border-sky-200">
                        Official Blue Tick Active
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 mt-0.5">
                      Your profile across the website displays the official blue tick verification mark confirming your identity as Creator & Founder.
                    </p>
                  </div>
                </div>
              </div>

              {/* Exact Google Business Verification Match */}
              <div className="p-4 rounded-2xl bg-white border border-[#E5E7EB] text-[#111827] space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <GoogleVerifiedBusinessCard
                      businessName={founderForm.googleBusinessName || 'MENMEX DIGITAL SOLUTION TEAM'}
                      category={founderForm.googleBusinessCategory || 'Educational consultant'}
                      verificationText={founderForm.googleVerificationText || 'You manage this Business Profile'}
                    />
                  </div>
                  <span className="text-[10px] text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200 font-semibold">
                    Google Match Active
                  </span>
                </div>
                <p className="text-[11px] text-slate-600">
                  Matches your verified Google Business Profile (<span className="text-[#2563EB] font-bold">"{founderForm.googleBusinessName || 'MENMEX DIGITAL SOLUTION TEAM'}"</span> · Educational consultant) with the official <span className="text-[#111827] font-bold">"✓ You manage this Business Profile"</span> badge.
                </p>
              </div>
            </div>

            {founderSaved && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-300 text-xs text-emerald-900 rounded-lg font-semibold flex items-center gap-2 shadow-xs animate-in fade-in duration-200">
                <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 shrink-0" />
                <span>Successfully saved! Founder profile, verification badges, and executive photo updated.</span>
              </div>
            )}

            <form onSubmit={handleSaveFounder} className="space-y-4 text-xs">
              {/* Verification Settings */}
              <div className="p-3.5 rounded-lg bg-sky-50/60 border border-sky-100 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-sky-900 uppercase tracking-wider flex items-center gap-1.5">
                    <VerifiedBadge size="xs" />
                    Verification & Google Profile Settings
                  </span>
                  <label className="inline-flex items-center gap-1.5 cursor-pointer">
                    <input 
                      type="checkbox"
                      checked={founderForm.isVerified ?? true}
                      onChange={(e) => setFounderForm({ ...founderForm, isVerified: e.target.checked })}
                      className="rounded text-sky-600 focus:ring-sky-500"
                    />
                    <span className="text-xs font-bold text-slate-700">Blue Tick Active</span>
                  </label>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Badge Title</label>
                    <input
                      type="text"
                      value={founderForm.badgeTitle || "Verified Creator & Founder"}
                      onChange={(e) => setFounderForm({ ...founderForm, badgeTitle: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Google Profile Text</label>
                    <input
                      type="text"
                      value={founderForm.googleVerificationText || "You manage this Business Profile"}
                      onChange={(e) => setFounderForm({ ...founderForm, googleVerificationText: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Google Business Name</label>
                    <input
                      type="text"
                      value={founderForm.googleBusinessName || "MENMEX DIGITAL SOLUTION TEAM"}
                      onChange={(e) => setFounderForm({ ...founderForm, googleBusinessName: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Google Business Category</label>
                    <input
                      type="text"
                      value={founderForm.googleBusinessCategory || "Educational consultant"}
                      onChange={(e) => setFounderForm({ ...founderForm, googleBusinessCategory: e.target.value })}
                      className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Name</label>
                  <input
                    type="text"
                    value={founderForm.name}
                    onChange={(e) => setFounderForm({ ...founderForm, name: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Title</label>
                  <input
                    type="text"
                    value={founderForm.title}
                    onChange={(e) => setFounderForm({ ...founderForm, title: e.target.value })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Short Biography</label>
                <textarea
                  rows={2}
                  value={founderForm.shortBio}
                  onChange={(e) => setFounderForm({ ...founderForm, shortBio: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Full Biography</label>
                <textarea
                  rows={5}
                  value={founderForm.fullBiography}
                  onChange={(e) => setFounderForm({ ...founderForm, fullBiography: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Professional Background</label>
                <textarea
                  rows={3}
                  value={founderForm.professionalBackground}
                  onChange={(e) => setFounderForm({ ...founderForm, professionalBackground: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">WhatsApp Link</label>
                  <input
                    type="url"
                    value={founderForm.socialLinks.whatsapp}
                    onChange={(e) => setFounderForm({ ...founderForm, socialLinks: { ...founderForm.socialLinks, whatsapp: e.target.value } })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Facebook Link</label>
                  <input
                    type="url"
                    value={founderForm.socialLinks.facebook}
                    onChange={(e) => setFounderForm({ ...founderForm, socialLinks: { ...founderForm.socialLinks, facebook: e.target.value } })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div>
                <ImageUploader
                  label="Founder Executive Portrait"
                  aspectRatioLabel="Square 1:1 portrait photo"
                  currentImage={founderForm.founderImage}
                  onImageSelected={(img) => setFounderForm({ ...founderForm, founderImage: img })}
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-6 py-2.5 bg-sky-600 hover:bg-sky-500 text-white shadow-xs font-bold rounded text-xs cursor-pointer flex items-center gap-2 disabled:opacity-50 transition-all shadow-xs"
                >
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{isSaving ? 'Saving...' : 'Save Founder Profile'}</span>
                </button>

                {founderSaved && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 px-3.5 py-2 rounded-md shadow-xs animate-in fade-in">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Successfully saved</span>
                  </span>
                )}
              </div>
            </form>
          </div>
        )}

        {/* ================= SECTION 6: ANNOUNCEMENTS & BRAND ================= */}
        {activeAdminTab === 'announcements' && (
          <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 max-w-3xl space-y-6">
            <div>
              <h2 className="text-xl font-bold text-slate-900">Website Announcements & Brand Identity</h2>
              <p className="text-xs text-slate-500">
                Manage top announcement bulletin ticker, brand slogans, and positioning statements.
              </p>
            </div>

            {settingsSaved && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-300 text-xs text-emerald-900 rounded-lg font-semibold flex items-center gap-2 shadow-xs animate-in fade-in duration-200">
                <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 shrink-0" />
                <span>Successfully saved! Website announcements, hero banner, and brand identity updated.</span>
              </div>
            )}

            <form onSubmit={handleSaveSettings} className="space-y-6 text-xs">
              
              {/* LIVE WEBSITE VIEWS MANAGER */}
              <div className="p-4 sm:p-5 bg-[#060D1A] text-white rounded-xl border border-slate-800 shadow-sm space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="relative flex h-2.5 w-2.5">
                      <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75"></span>
                      <span className="relative inline-flex rounded-full h-2.5 w-2.5 bg-emerald-500"></span>
                    </span>
                    <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                      <Eye className="w-4 h-4 text-sky-400" />
                      <span>Live Website Views Counter</span>
                    </h3>
                  </div>
                  <span className="text-[10px] text-sky-300 font-mono bg-sky-950 px-2 py-0.5 rounded border border-sky-800 self-start sm:self-auto">
                    Auto-increments on page view & clicks
                  </span>
                </div>
                <p className="text-[11px] text-slate-300 leading-relaxed">
                  Every time a visitor searches, clicks, and opens the website, this view counter automatically increases, updates the top bar, and sticks permanently to the database. You can also view or calibrate the count below:
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-300 uppercase mb-1">
                      Current Total Views
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={settingsForm.websiteViews ?? 1428}
                      onChange={(e) => setSettingsForm({
                        ...settingsForm,
                        websiteViews: parseInt(e.target.value, 10) || 0
                      })}
                      className="w-full px-3 py-2 bg-slate-900 border border-slate-700 text-white font-mono font-bold rounded-lg text-sm focus:outline-none focus:border-sky-400"
                    />
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-300 uppercase mb-1">
                      Quick View Boost
                    </label>
                    <div className="flex items-center gap-1.5 pt-0.5">
                      <button
                        type="button"
                        onClick={() => setSettingsForm({
                          ...settingsForm,
                          websiteViews: (settingsForm.websiteViews ?? 1428) + 50
                        })}
                        className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-sky-300 rounded text-[11px] font-semibold border border-slate-700 cursor-pointer"
                      >
                        +50 Views
                      </button>
                      <button
                        type="button"
                        onClick={() => setSettingsForm({
                          ...settingsForm,
                          websiteViews: (settingsForm.websiteViews ?? 1428) + 100
                        })}
                        className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-sky-300 rounded text-[11px] font-semibold border border-slate-700 cursor-pointer"
                      >
                        +100 Views
                      </button>
                      <button
                        type="button"
                        onClick={() => setSettingsForm({
                          ...settingsForm,
                          websiteViews: (settingsForm.websiteViews ?? 1428) + 500
                        })}
                        className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-sky-300 rounded text-[11px] font-semibold border border-slate-700 cursor-pointer"
                      >
                        +500 Views
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              {/* GOOGLE SEARCH FAVICON & LOGO */}
              <div className="p-4 bg-[#EFF6FF] text-[#111827] rounded-2xl border border-sky-200 space-y-4">
                <div className="flex items-center justify-between flex-wrap gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-xl bg-white border border-sky-200 flex items-center justify-center">
                      <Globe className="w-4 h-4 text-[#2563EB]" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-[#111827] uppercase tracking-wider">
                        Google Search Favicon & Logo
                      </h3>
                      <p className="text-[11px] text-slate-600">
                        Controls what logo Google Search displays next to <span className="font-mono text-[#2563EB]">menmexdigital.site</span>
                      </p>
                    </div>
                  </div>
                  <span className="text-[10px] text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-lg border border-emerald-200 font-semibold font-mono">
                    Configured & Active
                  </span>
                </div>

                {/* Google Search Live Preview Card */}
                <div className="p-3.5 bg-white text-slate-900 rounded-lg border border-slate-200 shadow-sm space-y-1.5">
                  <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block">
                    Google Search Result Appearance
                  </span>
                  
                  {/* Google Search Result Item */}
                  <div className="space-y-1 pt-1">
                    <div className="flex items-center gap-2">
                      {/* Logo next to URL (Replaces the Round Earth!) */}
                      <div className="w-6 h-6 rounded-full overflow-hidden bg-white border border-slate-200 p-0.5 shrink-0 flex items-center justify-center shadow-xs">
                        <img 
                          src="/logo.png" 
                          alt="MNX Logo" 
                          className="w-full h-full object-contain"
                        />
                      </div>
                      <div className="flex flex-col text-[11px] leading-tight">
                        <span className="font-semibold text-slate-900">menmexdigital.site</span>
                        <span className="text-[10px] text-slate-500 truncate">https://menmexdigital.site</span>
                      </div>
                    </div>

                    <h4 className="text-sm font-bold text-blue-700 hover:underline cursor-pointer leading-tight pt-0.5">
                      MENMEX DIGITAL SOLUTION TEAM
                    </h4>

                    <p className="text-xs text-slate-600 leading-snug">
                      Online Consultancy & Advisory. Professional guidance for resolving complex online service and educational challenges. Request Service.
                    </p>
                  </div>
                </div>

                {/* Status & Re-indexing Steps */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800 space-y-1.5">
                    <span className="text-[11px] font-bold text-sky-300 block">
                      Why Did Google Show the Round Earth?
                    </span>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      Google displays the default blue globe ("round earth") whenever a newly created site is missing <code className="text-sky-300 text-[10px]">&lt;link rel="icon"&gt;</code> tags in the HTML header or Googlebot has not re-crawled the icon yet.
                    </p>
                  </div>

                  <div className="p-3 rounded-lg bg-slate-950/60 border border-slate-800 space-y-1.5">
                    <span className="text-[11px] font-bold text-emerald-400 block">
                      How Google Will Show Your Logo Now
                    </span>
                    <p className="text-[11px] text-slate-300 leading-relaxed">
                      We have generated <code className="text-sky-300 text-[10px]">/favicon.ico</code>, <code className="text-sky-300 text-[10px]">/logo.png</code> (high-res 1:1), added Schema.org Organization logo data, and updated <code className="text-sky-300 text-[10px]">robots.txt</code>.
                    </p>
                  </div>
                </div>

                <div className="p-3 rounded-lg bg-sky-950/40 border border-sky-500/20 text-[11px] text-slate-300 space-y-1">
                  <span className="text-white font-semibold block">⚡ Want Google to update it faster?</span>
                  <p>
                    Open <strong>Google Search Console</strong> (<a href="https://search.google.com/search-console" target="_blank" rel="noopener noreferrer" className="text-sky-400 underline">search.google.com/search-console</a>), enter <code className="text-sky-300 font-mono">https://menmexdigital.site</code> in the search bar at top, and click <strong>"Request Indexing"</strong>. Googlebot will recrawl the homepage and update the icon in search results.
                  </p>
                </div>
              </div>

              {/* FRONT PAGE HERO SECTION TEXTS */}
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">
                    Front Page Hero Section Texts
                  </h3>
                  <span className="text-[10px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                    Front Page Live Sync
                  </span>
                </div>
                
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
                    Front Page Status Badge
                  </label>
                  <input
                    type="text"
                    placeholder="MENMEX DIGITAL SOLUTION TEAM"
                    value={settingsForm.hero?.badgeText || ''}
                    onChange={(e) => setSettingsForm({
                      ...settingsForm,
                      hero: { ...(settingsForm.hero || {} as any), badgeText: e.target.value }
                    })}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                  />
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
                    Main Hero Headline
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Simplifying Digital Processes. Connecting People to Opportunities."
                    value={settingsForm.hero?.headline || ''}
                    onChange={(e) => setSettingsForm({
                      ...settingsForm,
                      hero: { ...(settingsForm.hero || {} as any), headline: e.target.value }
                    })}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs font-medium"
                  />
                  <span className="text-[10px] text-slate-400">
                    Leave blank to show the stylized gradient headline.
                  </span>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
                    Hero Sub-headline / Description
                  </label>
                  <textarea
                    rows={2}
                    placeholder="Professional digital services, verified academic admissions guidance, and bespoke technology engineering for individuals, students, and businesses."
                    value={settingsForm.hero?.subheadline || ''}
                    onChange={(e) => setSettingsForm({
                      ...settingsForm,
                      hero: { ...(settingsForm.hero || {} as any), subheadline: e.target.value }
                    })}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              </div>

              {/* BULLETIN TICKER */}
              <div className="p-4 bg-slate-50 rounded-lg border border-slate-200 space-y-3">
                <label className="flex items-center gap-2 cursor-pointer text-xs font-semibold text-slate-900">
                  <input
                    type="checkbox"
                    checked={settingsForm.announcementBanner.enabled}
                    onChange={(e) => setSettingsForm({
                      ...settingsForm,
                      announcementBanner: { ...settingsForm.announcementBanner, enabled: e.target.checked }
                    })}
                    className="rounded text-sky-500 focus:ring-sky-500"
                  />
                  <span>Display Top Official Bulletin Ticker</span>
                </label>

                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Bulletin Text</label>
                  <input
                    type="text"
                    value={settingsForm.announcementBanner.text}
                    onChange={(e) => setSettingsForm({
                      ...settingsForm,
                      announcementBanner: { ...settingsForm.announcementBanner, text: e.target.value }
                    })}
                    className="w-full px-3 py-2 bg-white border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Official Brand Slogan</label>
                <input
                  type="text"
                  value={settingsForm.brandSlogan}
                  onChange={(e) => setSettingsForm({ ...settingsForm, brandSlogan: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Brand Positioning Statement</label>
                <input
                  type="text"
                  value={settingsForm.brandPositioning}
                  onChange={(e) => setSettingsForm({ ...settingsForm, brandPositioning: e.target.value })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div>
                <ImageUploader
                  label="Official Company Logo (Header & Footer)"
                  aspectRatioLabel="Recommended: Transparent PNG, SVG, or WebP logo icon or wordmark"
                  currentImage={settingsForm.logoUrl || ''}
                  onImageSelected={(img) => setSettingsForm({
                    ...settingsForm,
                    logoUrl: img
                  })}
                />
              </div>

              <div>
                <ImageUploader
                  label="Front Page Hero Banner Image (Optional)"
                  aspectRatioLabel="Upload custom photo or banner from device gallery"
                  currentImage={settingsForm.hero?.heroImage || ''}
                  onImageSelected={(img) => setSettingsForm({
                    ...settingsForm,
                    hero: { ...settingsForm.hero, heroImage: img }
                  })}
                />
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-6 py-2.5 bg-sky-600 hover:bg-sky-500 text-white shadow-xs font-bold rounded text-xs cursor-pointer flex items-center gap-2 disabled:opacity-50 transition-all shadow-xs"
                >
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
                </button>

                {settingsSaved && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 px-3.5 py-2 rounded-md shadow-xs animate-in fade-in">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Successfully saved</span>
                  </span>
                )}
              </div>
            </form>
          </div>
        )}

        {/* ================= SECTION 7: CONTACT SUBMISSIONS ================= */}
        {activeAdminTab === 'contacts' && (
          <div className="space-y-6">
            <div>
              <h2 className="text-xl font-bold text-slate-900">General Contact Submissions</h2>
              <p className="text-xs text-slate-500">
                Messages received from website visitors via the Contact Us form.
              </p>
            </div>

            <div className="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-xs">
              <div className="divide-y divide-slate-100">
                {data.contacts.length === 0 ? (
                  <div className="p-8 text-center text-slate-400 text-xs">
                    No contact submissions recorded.
                  </div>
                ) : (
                  data.contacts.map((cnt) => (
                    <div key={cnt.id} className="p-5 hover:bg-slate-50 transition-colors space-y-2 text-xs">
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <span className="font-bold text-slate-900 text-sm">{cnt.name}</span>
                          <span className="text-slate-400">·</span>
                          <span className="font-mono text-slate-600">{cnt.phone}</span>
                          {cnt.email && (
                            <>
                              <span className="text-slate-400">·</span>
                              <span className="text-slate-500">{cnt.email}</span>
                            </>
                          )}
                        </div>
                        <span className="text-slate-400 text-[11px]">{cnt.createdAt}</span>
                      </div>

                      <div className="font-semibold text-slate-800">
                        {cnt.subject}
                      </div>

                      <p className="text-slate-600 leading-relaxed bg-slate-50 p-3 rounded border border-slate-200">
                        {cnt.message}
                      </p>

                      <div className="pt-1 flex items-center gap-3">
                        <a
                          href={`https://wa.me/${cnt.phone.replace(/[^0-9]/g, '')}?text=Hello%20${encodeURIComponent(cnt.name)},%20this%20is%20MNX%20DIGITAL%20TEAM%20SOLUTIONS%20responding%20to%20your%20website%20inquiry.`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-emerald-700 hover:text-emerald-800 font-semibold inline-flex items-center gap-1"
                        >
                          <MessageCircle className="w-3.5 h-3.5" />
                          <span>WhatsApp Reply</span>
                        </a>
                        <button
                          onClick={() => markContactRead(cnt.id, !cnt.isRead)}
                          className="text-slate-500 hover:text-slate-700 font-medium cursor-pointer"
                        >
                          {cnt.isRead ? 'Mark as Unread' : 'Mark as Addressed'}
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        )}

        {/* ================= SECTION 8: SEO & SITE SETTINGS ================= */}
        {activeAdminTab === 'settings' && (
          <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 max-w-3xl space-y-6">
            <div>
              <h2 className="text-xl font-bold text-slate-900">SEO & Official Contact Settings</h2>
              <p className="text-xs text-slate-500">
                Configure search engine title tags, meta descriptions, and official telephone numbers.
              </p>
            </div>

            {settingsSaved && (
              <div className="p-3.5 bg-emerald-50 border border-emerald-300 text-xs text-emerald-900 rounded-lg font-semibold flex items-center gap-2 shadow-xs animate-in fade-in duration-200">
                <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 shrink-0" />
                <span>Successfully saved! SEO title tag, meta descriptions, and official contacts updated.</span>
              </div>
            )}

            <form onSubmit={handleSaveSettings} className="space-y-4 text-xs">
              <div>
                <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">SEO Title Tag</label>
                <input
                  type="text"
                  value={settingsForm.seoMeta.siteTitle}
                  onChange={(e) => setSettingsForm({
                    ...settingsForm,
                    seoMeta: { ...settingsForm.seoMeta, siteTitle: e.target.value }
                  })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">SEO Meta Description</label>
                <textarea
                  rows={2}
                  value={settingsForm.seoMeta.metaDescription}
                  onChange={(e) => setSettingsForm({
                    ...settingsForm,
                    seoMeta: { ...settingsForm.seoMeta, metaDescription: e.target.value }
                  })}
                  className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Official Telephone</label>
                  <input
                    type="text"
                    value={settingsForm.contactDetails.phone}
                    onChange={(e) => setSettingsForm({
                      ...settingsForm,
                      contactDetails: { ...settingsForm.contactDetails, phone: e.target.value }
                    })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Official WhatsApp</label>
                  <input
                    type="text"
                    value={settingsForm.contactDetails.whatsapp}
                    onChange={(e) => setSettingsForm({
                      ...settingsForm,
                      contactDetails: { ...settingsForm.contactDetails, whatsapp: e.target.value }
                    })}
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Official Contact Email (Shown in Footer)</label>
                  <input
                    type="email"
                    value={settingsForm.contactDetails.email || ''}
                    onChange={(e) => setSettingsForm({
                      ...settingsForm,
                      contactDetails: { ...settingsForm.contactDetails, email: e.target.value }
                    })}
                    placeholder="support@menmexdigital.com"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Corporate Address (Shown in Footer)</label>
                  <input
                    type="text"
                    value={settingsForm.contactDetails.address || ''}
                    onChange={(e) => setSettingsForm({
                      ...settingsForm,
                      contactDetails: { ...settingsForm.contactDetails, address: e.target.value }
                    })}
                    placeholder="Enugu, Nigeria"
                    className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                  />
                </div>
              </div>

              <div className="pt-3 border-t border-slate-200 space-y-3">
                <div>
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider">Footer &amp; Social Contact Links</h3>
                  <p className="text-[11px] text-slate-500">
                    Update every link displayed in the &ldquo;Connect With Us&rdquo; section at the bottom of your website.
                  </p>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">WhatsApp Link</label>
                    <input
                      type="text"
                      value={founderForm.socialLinks?.whatsapp || ''}
                      onChange={(e) => setFounderForm({
                        ...founderForm,
                        socialLinks: { ...founderForm.socialLinks, whatsapp: e.target.value }
                      })}
                      placeholder="https://wa.me/234..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Facebook Link</label>
                    <input
                      type="text"
                      value={founderForm.socialLinks?.facebook || ''}
                      onChange={(e) => setFounderForm({
                        ...founderForm,
                        socialLinks: { ...founderForm.socialLinks, facebook: e.target.value }
                      })}
                      placeholder="https://facebook.com/..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">YouTube Link</label>
                    <input
                      type="text"
                      value={founderForm.socialLinks?.youtube || ''}
                      onChange={(e) => setFounderForm({
                        ...founderForm,
                        socialLinks: { ...founderForm.socialLinks, youtube: e.target.value }
                      })}
                      placeholder="https://youtube.com/..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">TikTok Link</label>
                    <input
                      type="text"
                      value={founderForm.socialLinks?.tiktok || ''}
                      onChange={(e) => setFounderForm({
                        ...founderForm,
                        socialLinks: { ...founderForm.socialLinks, tiktok: e.target.value }
                      })}
                      placeholder="https://tiktok.com/@..."
                      className="w-full px-3 py-2 bg-slate-50 border border-slate-200 rounded-lg text-xs"
                    />
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3 pt-2">
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-6 py-2.5 bg-sky-600 hover:bg-sky-500 text-white shadow-xs font-bold rounded text-xs cursor-pointer flex items-center gap-2 disabled:opacity-50 transition-all shadow-xs"
                >
                  {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                  <span>{isSaving ? 'Saving...' : 'Save All Settings'}</span>
                </button>

                {settingsSaved && (
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 px-3.5 py-2 rounded-md shadow-xs animate-in fade-in">
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                    <span>Successfully saved</span>
                  </span>
                )}
              </div>
            </form>
          </div>
        )}

        {/* ================= SECTION 9: AUTOMATED ALERTS (EMAIL & WHATSAPP) ================= */}
        {activeAdminTab === 'automation' && (
          <div className="space-y-8 max-w-4xl">
            <AdminAlarmPanel />
            
            {/* Header & Concept Explainer Card */}
            <div className="bg-[#EFF6FF] text-[#111827] rounded-3xl p-6 sm:p-8 border border-sky-200/80 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="inline-flex items-center gap-2 bg-white text-[#2563EB] px-3 py-1 rounded-full text-xs font-bold border border-sky-200 mb-2">
                    <Activity className="w-3.5 h-3.5" />
                    <span>Real-Time Multi-Channel Routing</span>
                  </div>
                  <h2 className="text-2xl font-extrabold tracking-tight text-[#111827]">
                    Automated Website Dispatch Engine
                  </h2>
                  <p className="text-slate-600 text-xs sm:text-sm mt-1 leading-relaxed max-w-2xl">
                    Every request submitted on the website is automatically dispatched to all three channels simultaneously:
                  </p>
                </div>

                <button
                  type="button"
                  onClick={handleTestDispatch}
                  disabled={testingDispatch}
                  className="px-4 py-2.5 bg-gradient-to-r from-[#38BDF8] to-[#2563EB] hover:opacity-95 text-white font-bold rounded-xl text-xs transition-opacity flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {testingDispatch ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Dispatching Test...</span>
                    </>
                  ) : (
                    <>
                      <Send className="w-4 h-4" />
                      <span>Send Instant Test Alert</span>
                    </>
                  )}
                </button>
              </div>

              {/* 3-Channel Live Flow Visualization */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-3 border-t border-sky-200/70 text-xs">
                <div className="p-3.5 rounded-2xl bg-white border border-[#E5E7EB] space-y-1">
                  <div className="flex items-center gap-2 text-[#2563EB] font-bold">
                    <ShieldCheck className="w-4 h-4" />
                    <span>1. Admin Panel</span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Instant database log, unread counters, reference tracking, and internal notes.
                  </p>
                  <span className="inline-block mt-1 text-[10px] text-emerald-700 font-mono">
                    Status: Always Active
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-white border border-[#E5E7EB] space-y-1">
                  <div className="flex items-center gap-2 text-[#2563EB] font-bold">
                    <Mail className="w-4 h-4" />
                    <span>2. Direct Email</span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Full request breakdown automatically sent to your executive email inbox.
                  </p>
                  <span className="inline-block mt-1 text-[10px] text-slate-500 font-mono truncate block">
                    Target: {automationForm.notifyEmail || 'idrismohamed2521@gmail.com'}
                    {(automationForm.additionalNotifyEmails?.length || 0) > 0
                      ? ` (+${automationForm.additionalNotifyEmails!.length} more)`
                      : ''}
                  </span>
                </div>

                <div className="p-3.5 rounded-2xl bg-white border border-[#E5E7EB] space-y-1">
                  <div className="flex items-center gap-2 text-emerald-700 font-bold">
                    <Smartphone className="w-4 h-4 text-emerald-600" />
                    <span>3. Background WhatsApp</span>
                  </div>
                  <p className="text-[11px] text-slate-600">
                    Direct server message to your phone <strong>without opening WhatsApp</strong>.
                  </p>
                  <span className="inline-block mt-1 text-[10px] text-emerald-700 font-mono truncate block">
                    Number: {automationForm.notifyWhatsAppNumber || '+234 812 345 6789'}
                  </span>
                </div>
              </div>

              {testResult && (
                <div className={`p-3.5 rounded-2xl border text-xs flex items-center justify-between gap-3 ${
                  testResult.success
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                    : 'bg-rose-50 border-rose-200 text-rose-900'
                }`}>
                  <div className="flex items-center gap-2">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
                    <span>{testResult.message}</span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-500">
                    Checked just now
                  </span>
                </div>
              )}
            </div>

            {/* Forgotten Password & Branded Email Setup (non-secret branding, Render checklist, logo preview & test email) */}
            <EmailSetupPanel
              automationForm={automationForm}
              onChangeAutomation={setAutomationForm}
            />

            {/* Automation Preferences Form */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-6 shadow-xs">
              <div>
                <h3 className="text-lg font-bold text-slate-900">Notification Channels & Gateway Settings</h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Set the destination email address and phone number where automated alerts are delivered.
                </p>
              </div>

              {automationSaved && (
                <div className="p-3.5 bg-emerald-50 border border-emerald-300 text-xs text-emerald-900 rounded-lg font-semibold flex items-center gap-2 shadow-xs animate-in fade-in duration-200">
                  <CheckCircle2 className="w-4.5 h-4.5 text-emerald-600 shrink-0" />
                  <span>Successfully saved! Notification destinations and background gateway configured.</span>
                </div>
              )}

              <form onSubmit={handleSaveAutomation} className="space-y-6 text-xs">
                
                {/* 1. Email Notifications Card */}
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Mail className="w-4 h-4 text-sky-600" />
                      <span className="font-bold text-slate-900 text-sm">Automated Email Notifications</span>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={automationForm.enableEmailAlerts}
                        onChange={(e) => setAutomationForm({
                          ...automationForm,
                          enableEmailAlerts: e.target.checked
                        })}
                        className="sr-only peer"
                      />
                      <div className="w-10 h-5 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                      <span className="ml-2 text-xs font-medium text-slate-700">
                        {automationForm.enableEmailAlerts ? 'Active' : 'Disabled'}
                      </span>
                    </label>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
                      Primary Recipient Email Address
                    </label>
                    <input
                      type="email"
                      value={automationForm.notifyEmail}
                      onChange={(e) => setAutomationForm({
                        ...automationForm,
                        notifyEmail: e.target.value
                      })}
                      placeholder="idrismohamed2521@gmail.com"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-xs font-mono focus:border-sky-500 focus:outline-hidden"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Primary email that receives every new application, enquiry, and contact alert.
                    </p>
                  </div>

                  {/* Additional Admin Notification Emails */}
                  <div className="pt-3 border-t border-slate-200 space-y-2.5">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase">
                        Additional Admin Notification Emails ({automationForm.additionalNotifyEmails?.length || 0})
                      </label>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Add as many other admin or staff emails as you want. Every email listed here will also receive instant alerts when a new application arrives.
                      </p>
                    </div>

                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="email"
                        value={extraEmailInput}
                        onChange={(e) => {
                          setExtraEmailInput(e.target.value);
                          setExtraEmailError('');
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            const clean = extraEmailInput.trim().toLowerCase();
                            if (!clean) return;
                            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
                              setExtraEmailError('Please enter a valid email address.');
                              return;
                            }
                            const current = Array.isArray(automationForm.additionalNotifyEmails)
                              ? automationForm.additionalNotifyEmails
                              : [];
                            if (current.includes(clean) || automationForm.notifyEmail?.trim().toLowerCase() === clean) {
                              setExtraEmailError('This email is already in the notification list.');
                              return;
                            }
                            setAutomationForm({
                              ...automationForm,
                              additionalNotifyEmails: [...current, clean]
                            });
                            setExtraEmailInput('');
                            setExtraEmailError('');
                          }
                        }}
                        placeholder="other-admin@gmail.com"
                        className="flex-1 min-h-[40px] px-3.5 py-2 bg-white border border-slate-300 rounded-lg text-xs font-mono focus:border-sky-500 focus:outline-hidden"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const clean = extraEmailInput.trim().toLowerCase();
                          if (!clean) return;
                          if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(clean)) {
                            setExtraEmailError('Please enter a valid email address.');
                            return;
                          }
                          const current = Array.isArray(automationForm.additionalNotifyEmails)
                            ? automationForm.additionalNotifyEmails
                            : [];
                          if (current.includes(clean) || automationForm.notifyEmail?.trim().toLowerCase() === clean) {
                            setExtraEmailError('This email is already in the notification list.');
                            return;
                          }
                          setAutomationForm({
                            ...automationForm,
                            additionalNotifyEmails: [...current, clean]
                          });
                          setExtraEmailInput('');
                          setExtraEmailError('');
                        }}
                        className="min-h-[40px] px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white rounded-lg text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Email</span>
                      </button>
                    </div>

                    {extraEmailError && (
                      <p className="text-[11px] text-rose-600 font-semibold">{extraEmailError}</p>
                    )}

                    {(automationForm.additionalNotifyEmails?.length || 0) > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {automationForm.additionalNotifyEmails!.map((em) => (
                          <span
                            key={em}
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-sky-200 text-[11px] font-mono text-slate-800"
                          >
                            <Mail className="w-3 h-3 text-sky-600 shrink-0" />
                            <span>{em}</span>
                            <button
                              type="button"
                              onClick={() =>
                                setAutomationForm({
                                  ...automationForm,
                                  additionalNotifyEmails: (automationForm.additionalNotifyEmails || []).filter(
                                    (x) => x !== em
                                  )
                                })
                              }
                              className="text-slate-400 hover:text-rose-600 cursor-pointer ml-0.5"
                              title={`Remove ${em}`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                    <p className="text-[10px] text-slate-500">
                      Remember to click <strong>Save Automation Settings</strong> below after adding or removing emails.
                    </p>
                  </div>
                </div>

                {/* 1b. Android Phone Alarm & Push Alerts Card */}
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Bell className="w-4 h-4 text-rose-600" />
                      <span className="font-bold text-slate-900 text-sm">Instant Android Phone Alarm &amp; Push Alerts</span>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={automationForm.enablePushAlerts !== false}
                        onChange={(e) => setAutomationForm({
                          ...automationForm,
                          enablePushAlerts: e.target.checked
                        })}
                        className="sr-only peer"
                      />
                      <div className="w-10 h-5 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-rose-600"></div>
                      <span className="ml-2 text-xs font-medium text-slate-700">
                        {automationForm.enablePushAlerts !== false ? 'Active' : 'Disabled'}
                      </span>
                    </label>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
                      Optional ntfy Urgent Alarm Topic (for Locked-Screen Siren on Android)
                    </label>
                    <input
                      type="text"
                      value={automationForm.ntfyTopic || ''}
                      onChange={(e) => setAutomationForm({
                        ...automationForm,
                        ntfyTopic: e.target.value
                      })}
                      placeholder="e.g. menmex-alerts-private-9x7k"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-xs font-mono focus:border-sky-500 focus:outline-hidden"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Use a hard-to-guess private topic name and subscribe to it in the free Android <strong>ntfy</strong> app with urgent priority sound enabled. Can also be set via Render env var <code>NTFY_TOPIC</code>.
                    </p>
                  </div>
                </div>

                {/* 2. WhatsApp Background Gateway Card */}
                <div className="p-4 rounded-xl border border-slate-200 bg-slate-50/50 space-y-4">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Smartphone className="w-4 h-4 text-emerald-600" />
                      <span className="font-bold text-slate-900 text-sm">Background WhatsApp API Gateway</span>
                    </div>
                    <label className="relative inline-flex items-center cursor-pointer">
                      <input
                        type="checkbox"
                        checked={automationForm.enableWhatsAppAlerts}
                        onChange={(e) => setAutomationForm({
                          ...automationForm,
                          enableWhatsAppAlerts: e.target.checked
                        })}
                        className="sr-only peer"
                      />
                      <div className="w-10 h-5 bg-slate-300 peer-focus:outline-hidden rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
                      <span className="ml-2 text-xs font-medium text-slate-700">
                        {automationForm.enableWhatsAppAlerts ? 'Active' : 'Disabled'}
                      </span>
                    </label>
                  </div>

                  <div>
                    <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
                      Your WhatsApp Telephone Number (with country code)
                    </label>
                    <input
                      type="text"
                      value={automationForm.notifyWhatsAppNumber}
                      onChange={(e) => setAutomationForm({
                        ...automationForm,
                        notifyWhatsAppNumber: e.target.value
                      })}
                      placeholder="+234 812 345 6789"
                      className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-xs font-mono focus:border-sky-500 focus:outline-hidden"
                    />
                    <p className="text-[11px] text-slate-500 mt-1">
                      Example: <span className="font-mono text-slate-700">+2348123456789</span>. This is where WhatsApp messages are delivered automatically.
                    </p>
                  </div>

                  {/* Provider Selector */}
                  <div className="space-y-2 pt-1">
                    <label className="block text-[10px] font-bold text-slate-700 uppercase">
                      Automated Background Delivery Method
                    </label>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div 
                        onClick={() => setAutomationForm({ ...automationForm, whatsAppGatewayProvider: 'callmebot' })}
                        className={`p-3 rounded-lg border cursor-pointer transition-all ${
                          automationForm.whatsAppGatewayProvider === 'callmebot'
                            ? 'bg-sky-50 border-sky-400 text-slate-900'
                            : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-bold text-xs">CallMeBot Free WhatsApp API</span>
                          {automationForm.whatsAppGatewayProvider === 'callmebot' && (
                            <Check className="w-3.5 h-3.5 text-sky-600" />
                          )}
                        </div>
                        <p className="text-[10px] text-slate-500 leading-normal">
                          Free direct WhatsApp messenger API. Sends messages in the background in seconds.
                        </p>
                      </div>

                      <div 
                        onClick={() => setAutomationForm({ ...automationForm, whatsAppGatewayProvider: 'webhook' })}
                        className={`p-3 rounded-lg border cursor-pointer transition-all ${
                          automationForm.whatsAppGatewayProvider === 'webhook'
                            ? 'bg-sky-50 border-sky-400 text-slate-900'
                            : 'bg-white border-slate-200 text-slate-600 hover:border-slate-300'
                        }`}
                      >
                        <div className="flex items-center justify-between mb-1">
                          <span className="font-bold text-xs">Custom Webhook / Twilio / Meta</span>
                          {automationForm.whatsAppGatewayProvider === 'webhook' && (
                            <Check className="w-3.5 h-3.5 text-sky-600" />
                          )}
                        </div>
                        <p className="text-[10px] text-slate-500 leading-normal">
                          Connect any external webhook endpoint (Zapier, Make, n8n, Twilio, or Meta Cloud API).
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* CallMeBot API Key & 30-Second Guide */}
                  {automationForm.whatsAppGatewayProvider === 'callmebot' && (
                    <div className="space-y-3 pt-2">
                      <div className="bg-sky-50 border border-sky-200 p-3.5 rounded-lg text-slate-800 space-y-1.5">
                        <span className="font-bold text-sky-950 text-[11px] block uppercase tracking-wider">
                          How CallMeBot sends WhatsApp messages automatically (30-second setup):
                        </span>
                        <ol className="list-decimal list-inside text-[11px] text-slate-700 space-y-1.5 leading-relaxed">
                          <li>
                            Save active CallMeBot WhatsApp number <strong>+34 623 78 64 49</strong> or{' '}
                            <a 
                              href="https://wa.me/34623786449?text=I%20allow%20callmebot%20to%20send%20me%20messages" 
                              target="_blank" 
                              rel="noopener noreferrer"
                              className="text-sky-800 underline font-bold hover:text-sky-950 inline-flex items-center gap-1"
                            >
                              <span>Tap here to open in WhatsApp</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </li>
                          <li>Send this exact text message to the bot: <code className="bg-white px-1.5 py-0.5 rounded border border-sky-300 font-mono font-bold text-slate-900">I allow callmebot to send me messages</code></li>
                          <li>CallMeBot will instantly reply with your free personal API key.</li>
                          <li>Paste your API key into the field below and click <strong>"Save Automation Settings"</strong>!</li>
                        </ol>
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
                          CallMeBot WhatsApp API Key
                        </label>
                        <input
                          type="text"
                          value={automationForm.whatsAppApiKey || ''}
                          onChange={(e) => setAutomationForm({
                            ...automationForm,
                            whatsAppApiKey: e.target.value
                          })}
                          placeholder="e.g. 1234567"
                          className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-xs font-mono focus:border-sky-500 focus:outline-hidden"
                        />
                      </div>
                    </div>
                  )}

                  {/* Custom Webhook URL */}
                  {automationForm.whatsAppGatewayProvider === 'webhook' && (
                    <div className="space-y-2 pt-2">
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">
                        Custom Webhook URL
                      </label>
                      <input
                        type="url"
                        value={automationForm.customWebhookUrl || ''}
                        onChange={(e) => setAutomationForm({
                          ...automationForm,
                          customWebhookUrl: e.target.value
                        })}
                        placeholder="https://hooks.zapier.com/hooks/catch/... or https://api.twilio.com/..."
                        className="w-full px-3.5 py-2.5 bg-white border border-slate-300 rounded-lg text-xs font-mono focus:border-sky-500 focus:outline-hidden"
                      />
                    </div>
                  )}
                </div>

                {/* Save Button */}
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <button
                    type="submit"
                    disabled={isSaving}
                    className="px-6 py-2.5 bg-sky-600 hover:bg-sky-500 text-white shadow-xs font-bold rounded text-xs cursor-pointer flex items-center gap-2 disabled:opacity-50 transition-all shadow-xs"
                  >
                    {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    <span>{isSaving ? 'Saving...' : 'Save Automation Settings'}</span>
                  </button>

                  {automationSaved && (
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-800 bg-emerald-100 border border-emerald-300 px-3.5 py-2 rounded-md shadow-xs animate-in fade-in">
                      <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                      <span>Successfully saved</span>
                    </span>
                  )}
                </div>
              </form>
            </div>

            {/* Live Multi-Channel Notification Logs */}
            <div className="bg-white rounded-xl border border-slate-200 p-6 sm:p-8 space-y-4 shadow-xs">
              <div className="flex items-center justify-between">
                <div>
                  <h3 className="text-base font-bold text-slate-900">
                    Live Multi-Channel Delivery Logs ({data.notificationLogs?.length || 0})
                  </h3>
                  <p className="text-xs text-slate-500">
                    Audit trail of recent requests dispatched to Admin Panel, Email, and WhatsApp.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={handleTestDispatch}
                  disabled={testingDispatch}
                  className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-semibold rounded text-xs transition-colors flex items-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3 h-3 text-sky-500" />
                  <span>Test New Event</span>
                </button>
              </div>

              {(!data.notificationLogs || data.notificationLogs.length === 0) ? (
                <div className="text-center py-8 bg-slate-50 rounded-lg border border-dashed border-slate-200 text-xs text-slate-500">
                  <Bell className="w-8 h-8 text-slate-300 mx-auto mb-2" />
                  <span>No automated alerts logged yet. Submit a message on the Contact or Consultancy page or click "Send Instant Test Alert" above to verify.</span>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200 text-slate-500 bg-slate-50 text-[10px] uppercase tracking-wider font-bold">
                        <th className="py-2.5 px-3">Time</th>
                        <th className="py-2.5 px-3">Type / Ref</th>
                        <th className="py-2.5 px-3">Sender</th>
                        <th className="py-2.5 px-3">Admin Panel</th>
                        <th className="py-2.5 px-3">Email Inbox</th>
                        <th className="py-2.5 px-3">Phone Alarm</th>
                        <th className="py-2.5 px-3">WhatsApp</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {data.notificationLogs.slice(0, 15).map((log) => (
                        <tr key={log.id} className="hover:bg-slate-50/80 transition-colors">
                          <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500 whitespace-nowrap">
                            {log.timestamp}
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="font-semibold text-slate-900 block font-mono text-[11px]">
                              {log.referenceOrSubject}
                            </span>
                            <span className="text-[10px] text-slate-400 capitalize">
                              {log.type} request
                            </span>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="font-medium text-slate-800 block">
                              {log.senderName}
                            </span>
                            <span className="text-[10px] font-mono text-slate-400">
                              {log.senderPhone}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                              <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                              <span>Logged</span>
                            </span>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              title={log.channels.email.message}
                              className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded border ${
                                log.channels.email.status === 'sent'
                                  ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                                  : log.channels.email.status === 'failed'
                                  ? 'text-rose-800 bg-rose-50 border-rose-200'
                                  : log.channels.email.status === 'logged'
                                  ? 'text-amber-800 bg-amber-50 border-amber-200'
                                  : 'text-slate-600 bg-slate-100 border-slate-200'
                              }`}
                            >
                              <Mail className="w-3 h-3" />
                              <span>
                                {log.channels.email.status === 'sent'
                                  ? 'Sent'
                                  : log.channels.email.status === 'failed'
                                  ? 'Failed'
                                  : log.channels.email.status === 'logged'
                                  ? 'Logged (needs key)'
                                  : 'Skipped'}
                              </span>
                            </span>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span
                              title={log.channels.phonePush?.message || 'Not sent'}
                              className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded border ${
                                log.channels.phonePush?.status === 'sent'
                                  ? 'text-emerald-800 bg-emerald-50 border-emerald-200'
                                  : log.channels.phonePush?.status === 'failed'
                                  ? 'text-rose-800 bg-rose-50 border-rose-200'
                                  : log.channels.phonePush?.status === 'logged'
                                  ? 'text-amber-800 bg-amber-50 border-amber-200'
                                  : 'text-slate-600 bg-slate-100 border-slate-200'
                              }`}
                            >
                              <Bell className="w-3 h-3" />
                              <span>
                                {log.channels.phonePush?.status === 'sent'
                                  ? `Sent (${log.channels.phonePush.deliveredCount || 1})`
                                  : log.channels.phonePush?.status === 'failed'
                                  ? 'Failed'
                                  : log.channels.phonePush?.status === 'logged'
                                  ? 'No device yet'
                                  : 'Skipped'}
                              </span>
                            </span>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded border ${
                              log.channels.whatsApp.status === 'sent'
                                ? 'text-emerald-800 bg-emerald-100 border-emerald-300'
                                : 'text-sky-800 bg-sky-50 border-sky-200'
                            }`}>
                              <Smartphone className="w-3 h-3 text-emerald-600" />
                              <span>{log.channels.whatsApp.status === 'sent' ? 'Sent' : log.channels.whatsApp.status === 'failed' ? 'Failed' : 'Pending'}</span>
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

          </div>
        )}

        {/* ================= SECTION 10: SECURITY & PASSWORD SETTINGS ================= */}
        {activeAdminTab === 'security' && (
          <div className="space-y-6 max-w-2xl">
            <div>
              <h2 className="text-xl font-bold text-slate-900 flex items-center gap-2">
                <Key className="w-5 h-5 text-sky-600" />
                <span>Admin Password Management</span>
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Customize your private administrator password. No username is required — only this password will be used to unlock your dashboard.
              </p>
            </div>

            {passwordChangeStatus.type === 'success' && (
              <div className="p-4 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{passwordChangeStatus.message}</span>
              </div>
            )}

            {passwordChangeStatus.type === 'error' && (
              <div className="p-4 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-500 shrink-0" />
                <span>{passwordChangeStatus.message}</span>
              </div>
            )}

            <div className="bg-white rounded-xl border border-slate-200 shadow-xs p-6 space-y-5">
              <h3 className="text-sm font-bold text-slate-900 uppercase tracking-wider pb-2 border-b border-slate-100">
                Change Your Password
              </h3>

              <form onSubmit={async (e) => {
                e.preventDefault();
                setPasswordChangeStatus({ type: 'loading' });
                if (newPasswordInput !== confirmPasswordInput) {
                  setPasswordChangeStatus({ type: 'error', message: 'New password and confirm password do not match.' });
                  return;
                }
                if (newPasswordInput.trim().length < 4) {
                  setPasswordChangeStatus({ type: 'error', message: 'New password must be at least 4 characters long.' });
                  return;
                }
                const res = await changeAdminPassword(currentPasswordInput, newPasswordInput);
                if (res.success) {
                  setPasswordChangeStatus({ type: 'success', message: res.message || 'Administrator password updated successfully!' });
                  setCurrentPasswordInput('');
                  setNewPasswordInput('');
                  setConfirmPasswordInput('');
                  setTimeout(() => setPasswordChangeStatus({ type: 'idle' }), 5000);
                } else {
                  setPasswordChangeStatus({ type: 'error', message: res.message || 'Failed to update password.' });
                }
              }} className="space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Current Password
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="Enter current password..."
                    value={currentPasswordInput}
                    onChange={(e) => setCurrentPasswordInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    New Password
                  </label>
                  <div className="relative">
                    <input
                      type={showNewPassword ? 'text' : 'password'}
                      required
                      placeholder="Enter your new password (minimum 4 characters)..."
                      value={newPasswordInput}
                      onChange={(e) => setNewPasswordInput(e.target.value)}
                      className="w-full px-3.5 py-2.5 pr-10 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:border-sky-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNewPassword(!showNewPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1 cursor-pointer"
                      aria-label={showNewPassword ? 'Hide password' : 'Show password'}
                    >
                      {showNewPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 uppercase tracking-wider mb-1">
                    Confirm New Password
                  </label>
                  <input
                    type="password"
                    required
                    placeholder="Re-type new password..."
                    value={confirmPasswordInput}
                    onChange={(e) => setConfirmPasswordInput(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-xs sm:text-sm bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={passwordChangeStatus.type === 'loading' || !newPasswordInput}
                    className="px-5 py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs rounded-md transition-all shadow-xs cursor-pointer flex items-center gap-2 disabled:opacity-50"
                  >
                    {passwordChangeStatus.type === 'loading' ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>Updating Password...</span>
                      </>
                    ) : (
                      <>
                        <Key className="w-3.5 h-3.5" />
                        <span>Save & Apply New Password</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>

            <div className="bg-sky-50 border border-sky-200/80 rounded-xl p-5 text-xs text-sky-950 space-y-2">
              <span className="font-bold block text-sm text-sky-900">
                🔒 Security & Discreet Public Access
              </span>
              <ul className="list-disc list-inside space-y-1 text-slate-700 leading-relaxed">
                <li><strong>Password-Only Gate:</strong> You only need to type your secret password to unlock this panel. No username field is requested.</li>
                <li><strong>Discreet Landing Page Sign:</strong> The public website shows only a quiet small lock icon in the footer copyright area. Normal visitors won't notice it.</li>
                <li><strong>Cloud Persistence:</strong> Your custom password is saved securely in your PostgreSQL cloud database.</li>
              </ul>
            </div>
          </div>
        )}

        </div>
      </div>
    </div>
  );
};
