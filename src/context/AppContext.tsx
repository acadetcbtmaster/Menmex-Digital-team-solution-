import React, { createContext, useContext, useState, useEffect } from 'react';
import { 
  AppDatabase, 
  EducationalArticle, 
  ServiceItem, 
  ProjectItem, 
  EnquiryRecord, 
  ContactSubmission, 
  FounderProfile, 
  SiteSettings,
  EnquiryStatus,
  NotificationLogItem,
  AutomationSettings,
  UserProfileRecord
} from '../types/index.ts';
import { AttestationServiceConfig, DocumentCategoryRecord } from '../types/attestation.ts';
import { initialData } from '../data/initialData.ts';

interface AdminUser {
  id?: string;
  username: string;
  adminCode?: string;
  email?: string;
  name: string;
  role: string;
  roleLabel?: string;
  isSuperAdmin?: boolean;
  adminRole?: 'super_admin' | 'sub_admin';
  permissions: string[];
}

interface AppContextType {
  data: AppDatabase;
  loading: boolean;
  activeTab: string;
  setActiveTab: (tab: string) => void;
  goBack: (fallbackTab?: string) => void;
  documentCategories: DocumentCategoryRecord[];
  documentServices: AttestationServiceConfig[];
  selectedDocumentCategoryId: string;
  setSelectedDocumentCategoryId: (id: string) => void;
  selectedAffidavitIdOrSlug: string | null;
  setSelectedAffidavitIdOrSlug: (idOrSlug: string | null) => void;
  editingAffidavitAppId: string | null;
  setEditingAffidavitAppId: (id: string | null) => void;
  postLoginTab: string | null;
  setPostLoginTab: (tab: string | null) => void;
  refreshDocumentCatalog: () => Promise<void>;
  selectedArticle: EducationalArticle | null;
  setSelectedArticle: (article: EducationalArticle | null) => void;
  selectedServiceForEnquiry: string | null;
  setSelectedServiceForEnquiry: (service: string | null) => void;
  adminUser: AdminUser | null;
  adminToken: string | null;
  adminLogin: (pass: string, identifier?: string) => Promise<{ success: boolean; message?: string }>;
  changeAdminPassword: (currentPassword: string, newPassword: string) => Promise<{ success: boolean; message?: string }>;
  adminLogout: () => void;
  studentUser: UserProfileRecord | null;
  studentToken: string | null;
  pendingPaymentRef: string | null;
  setPendingPaymentRef: (ref: string | null) => void;
  pendingAffidavitPaymentRef: string | null;
  setPendingAffidavitPaymentRef: (ref: string | null) => void;
  pendingResetToken: string | null;
  setPendingResetToken: (tok: string | null) => void;
  pendingVerifyEmailToken: string | null;
  setPendingVerifyEmailToken: (tok: string | null) => void;
  studentLogin: (email: string, password: string) => Promise<{ success: boolean; message?: string }>;
  studentRegister: (payload: {
    fullName: string;
    email: string;
    phoneNumber: string;
    password: string;
    passwordConfirmation: string;
  }) => Promise<{ success: boolean; message?: string; verificationToken?: string }>;
  studentLogout: () => Promise<void>;
  applyStudentSession: (user: UserProfileRecord, token: string | null) => void;
  applyAdminSession: (user: AdminUser, token: string | null) => void;
  refreshStudentProfile: () => Promise<void>;
  authFetch: (url: string, options?: RequestInit, roleHint?: 'student' | 'admin') => Promise<Response>;
  submitEnquiry: (enquiry: Omit<EnquiryRecord, 'id' | 'referenceNumber' | 'status' | 'submittedAt'>) => Promise<{ success: boolean; referenceNumber?: string; message?: string }>;
  updateEnquiryStatus: (id: string, status: EnquiryStatus, adminNotes?: string) => Promise<boolean>;
  submitContact: (contact: Omit<ContactSubmission, 'id' | 'createdAt' | 'isRead'>) => Promise<{ success: boolean; message?: string }>;
  markContactRead: (id: string, isRead: boolean) => Promise<boolean>;
  createArticle: (article: Partial<EducationalArticle>) => Promise<boolean>;
  updateArticle: (id: string, article: Partial<EducationalArticle>) => Promise<boolean>;
  deleteArticle: (id: string) => Promise<boolean>;
  createProject: (project: Partial<ProjectItem>) => Promise<boolean>;
  updateProject: (id: string, project: Partial<ProjectItem>) => Promise<boolean>;
  deleteProject: (id: string) => Promise<boolean>;
  updateService: (id: string, service: Partial<ServiceItem>) => Promise<boolean>;
  updateFounder: (founder: Partial<FounderProfile>) => Promise<boolean>;
  updateSettings: (settings: Partial<SiteSettings>) => Promise<boolean>;
  updateAutomationSettings: (automation: Partial<AutomationSettings>) => Promise<boolean>;
  testNotificationDispatch: (testMessage?: string) => Promise<{ success: boolean; message: string; log?: NotificationLogItem }>;
  resetToInitialData: () => Promise<boolean>;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
}

const AppContext = createContext<AppContextType | undefined>(undefined);

const normalizeDatabase = (raw: any): AppDatabase => {
  if (!raw || typeof raw !== 'object') return initialData;
  return {
    articles: Array.isArray(raw.articles) ? raw.articles : initialData.articles,
    services: Array.isArray(raw.services) ? raw.services : initialData.services,
    projects: Array.isArray(raw.projects) ? raw.projects : initialData.projects,
    enquiries: Array.isArray(raw.enquiries) ? raw.enquiries : initialData.enquiries,
    contacts: Array.isArray(raw.contacts) ? raw.contacts : initialData.contacts,
    notificationLogs: Array.isArray(raw.notificationLogs) ? raw.notificationLogs : (initialData.notificationLogs || []),
    founder: {
      ...initialData.founder,
      ...(raw.founder || {}),
      socialLinks: {
        ...initialData.founder.socialLinks,
        ...(raw.founder?.socialLinks || {})
      }
    },
    settings: {
      ...initialData.settings,
      ...(raw.settings || {}),
      hero: {
        ...initialData.settings.hero,
        ...(raw.settings?.hero || {})
      },
      announcementBanner: {
        ...initialData.settings.announcementBanner,
        ...(raw.settings?.announcementBanner || {})
      },
      contactDetails: {
        ...initialData.settings.contactDetails,
        ...(raw.settings?.contactDetails || {})
      },
      seoMeta: {
        ...initialData.settings.seoMeta,
        ...(raw.settings?.seoMeta || {})
      },
      websiteViews: typeof raw.settings?.websiteViews === 'number' ? raw.settings.websiteViews : 1428,
      automation: {
        ...(initialData.settings.automation || {}),
        ...(raw.settings?.automation || {})
      }
    }
  };
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [data, setData] = useState<AppDatabase>(() => {
    // Check localStorage cache first for instant initial render
    const cached = localStorage.getItem('mnx_db_cache') || localStorage.getItem('menmex_db_cache');
    if (cached) {
      try {
        const parsed = JSON.parse(cached);
        return normalizeDatabase(parsed);
      } catch {
        // ignore
      }
    }
    return initialData;
  });

  const [loading, setLoading] = useState<boolean>(true);
  const [activeTab, setActiveTabState] = useState<string>('home');
  const [tabHistory, setTabHistory] = useState<string[]>([]);
  const [documentCategories, setDocumentCategories] = useState<DocumentCategoryRecord[]>([
    {
      id: 'cat-affidavits-attestations',
      slug: 'affidavits-attestations',
      title: 'AFFIDAVITS & ATTESTATIONS',
      description:
        'Access different affidavit and attestation services for your personal, educational and administrative needs.',
      iconName: 'FileCheck2',
      sortOrder: 1,
      isActive: true,
      createdAt: '',
      updatedAt: ''
    }
  ]);
  const [documentServices, setDocumentServices] = useState<AttestationServiceConfig[]>([]);
  const [selectedDocumentCategoryId, setSelectedDocumentCategoryId] = useState<string>('cat-affidavits-attestations');
  const [selectedAffidavitIdOrSlug, setSelectedAffidavitIdOrSlug] = useState<string | null>(null);
  const [editingAffidavitAppId, setEditingAffidavitAppId] = useState<string | null>(null);
  const [postLoginTab, setPostLoginTab] = useState<string | null>(null);
  const [selectedArticle, setSelectedArticle] = useState<EducationalArticle | null>(null);
  const [selectedServiceForEnquiry, setSelectedServiceForEnquiry] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [studentUser, setStudentUser] = useState<UserProfileRecord | null>(null);
  const [studentToken, setStudentToken] = useState<string | null>(null);
  const [pendingPaymentRef, setPendingPaymentRef] = useState<string | null>(null);
  const [pendingAffidavitPaymentRef, setPendingAffidavitPaymentRef] = useState<string | null>(null);
  const [pendingResetToken, setPendingResetToken] = useState<string | null>(null);
  const [pendingVerifyEmailToken, setPendingVerifyEmailToken] = useState<string | null>(null);

  const setActiveTab = (nextTab: string) => {
    setActiveTabState((prev) => {
      if (prev && prev !== nextTab) {
        setTabHistory((hist) => [...hist.slice(-10), prev]);
      }
      return nextTab;
    });
  };

  const goBack = (fallbackTab = 'home') => {
    setTabHistory((hist) => {
      if (hist.length === 0) {
        setActiveTabState(fallbackTab);
        return [];
      }
      const previous = hist[hist.length - 1];
      setActiveTabState(previous);
      return hist.slice(0, -1);
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const refreshDocumentCatalog = async () => {
    try {
      const res = await fetch('/api/document-services/catalog');
      if (res.ok) {
        const json = await res.json();
        if (json.success) {
          if (Array.isArray(json.categories)) setDocumentCategories(json.categories);
          if (Array.isArray(json.services)) setDocumentServices(json.services);
        }
      }
    } catch {
      // keep existing catalog on network hiccup
    }
  };

  const authFetch = async (
    url: string,
    options: RequestInit = {},
    roleHint: 'student' | 'admin' = 'student'
  ): Promise<Response> => {
    const token = roleHint === 'admin' ? adminToken : studentToken;
    const headers = new Headers(options.headers || {});
    headers.set('X-Requested-With', 'XMLHttpRequest');
    if (token && !headers.has('Authorization')) {
      headers.set('Authorization', `Bearer ${token}`);
    }
    return fetch(url, {
      ...options,
      headers,
      credentials: 'include'
    });
  };

  const refreshStudentProfile = async () => {
    try {
      const [studentRes, adminRes] = await Promise.all([
        authFetch('/api/student/me', {}, 'student'),
        authFetch('/api/auth/me', {}, 'admin')
      ]);

      let loadedAdminFromAuthMe = false;
      if (adminRes.ok) {
        const adminJson = await adminRes.json();
        if (adminJson.success && adminJson.user) {
          loadedAdminFromAuthMe = true;
          setAdminUser(adminJson.user);
        }
      }

      if (studentRes.ok) {
        const json = await studentRes.json();
        if (json.success && json.user) {
          if (json.user.role === 'admin' && json.user.id === 'admin') {
            if (!loadedAdminFromAuthMe) {
              setAdminUser({
                id: 'admin',
                username: 'admin',
                adminCode: 'SA-001',
                name: json.user.fullName || 'Isaiah',
                role: 'Super Admin (Founder & CEO)',
                roleLabel: 'Super Admin (Founder & CEO)',
                isSuperAdmin: true,
                adminRole: 'super_admin',
                permissions: ['manage_content', 'manage_enquiries', 'manage_projects', 'site_settings', 'manage_automation', 'manage_attestations']
              });
            }
            setStudentUser(null);
            setStudentToken(null);
          } else {
            setStudentUser(json.user);
          }
        }
      } else if (studentRes.status === 401 || studentRes.status === 404) {
        setStudentUser(null);
        setStudentToken(null);
      }
    } catch {
      // ignore unauthenticated boot check
    }
  };

  // Fetch full data from server API
  const refreshData = async () => {
    try {
      const res = await fetch('/api/data');
      if (res.ok) {
        const json = await res.json();
        if (json.data) {
          const normalized = normalizeDatabase(json.data);
          setData(normalized);
          localStorage.setItem('mnx_db_cache', JSON.stringify(normalized));
        }
      }
    } catch (err) {
      console.warn('Could not load data from /api/data, using local cache:', err);
    } finally {
      setLoading(false);
    }
  };

  const incrementWebsiteViews = async () => {
    try {
      const res = await fetch('/api/views/increment', { method: 'POST' });
      if (res.ok) {
        const json = await res.json();
        if (json.success && typeof json.websiteViews === 'number') {
          setData(prev => {
            const next = {
              ...prev,
              settings: {
                ...prev.settings,
                websiteViews: json.websiteViews
              }
            };
            localStorage.setItem('mnx_db_cache', JSON.stringify(next));
            return next;
          });
        }
      }
    } catch {
      setData(prev => {
        const next = {
          ...prev,
          settings: {
            ...prev.settings,
            websiteViews: (prev.settings.websiteViews || 1428) + 1
          }
        };
        localStorage.setItem('mnx_db_cache', JSON.stringify(next));
        return next;
      });
    }
  };

  useEffect(() => {
    localStorage.removeItem('mnx_admin_user');
    localStorage.removeItem('menmex_admin_user');

    const params = new URLSearchParams(window.location.search);
    const affPayRef = params.get('affidavit_payment_ref');
    const affServiceSlug = params.get('affidavit_service');
    const rawRef = params.get('reference');
    const resetTok = params.get('reset_token');
    const verifyEmailTok = params.get('verify_email_token');
    const payRef = params.get('attestation_payment_ref') || (rawRef && !rawRef.startsWith('PAY-AFF-') ? rawRef : null);
    const resolvedAffRef = affPayRef || (rawRef && rawRef.startsWith('PAY-AFF-') ? rawRef : null);

    if (resetTok) {
      setPendingResetToken(resetTok);
      setActiveTab('student-portal');
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (verifyEmailTok) {
      setPendingVerifyEmailToken(verifyEmailTok);
      setActiveTab('student-portal');
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (resolvedAffRef) {
      setPendingAffidavitPaymentRef(resolvedAffRef);
      if (affServiceSlug) {
        setSelectedAffidavitIdOrSlug(affServiceSlug);
      }
      setActiveTab('affidavit-services');
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (payRef) {
      setPendingPaymentRef(payRef);
      setActiveTab('student-portal');
      window.history.replaceState({}, document.title, window.location.pathname);
    } else if (params.get('view') === 'admin') {
      setActiveTab('admin');
    }

    refreshData().then(() => {
      incrementWebsiteViews();
    });
    refreshDocumentCatalog();
    refreshStudentProfile();
  }, []);

  // Admin login (Super Admin passcode OR Sub-Admin email/username + password)
  const adminLogin = async (
    pass: string,
    identifier?: string
  ): Promise<{ success: boolean; message?: string }> => {
    try {
      const payload: Record<string, string> = { password: pass.trim() };
      if (identifier && identifier.trim()) {
        payload.identifier = identifier.trim();
      }
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'include',
        body: JSON.stringify(payload)
      });
      const resJson = await res.json();
      if (resJson.success && resJson.user) {
        setAdminUser(resJson.user);
        setAdminToken(resJson.token || null);
        return { success: true };
      }
      return { success: false, message: resJson.message || 'Incorrect administrator credentials.' };
    } catch {
      return { success: false, message: 'Unable to reach authentication server. Please try again.' };
    }
  };

  const changeAdminPassword = async (currentPassword: string, newPassword: string): Promise<{ success: boolean; message?: string }> => {
    try {
      const res = await authFetch(
        '/api/admin/change-password',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ currentPassword: currentPassword.trim(), newPassword: newPassword.trim() })
        },
        'admin'
      );
      const resJson = await res.json();
      if (resJson.success) {
        setData(prev => ({
          ...prev,
          settings: { ...prev.settings, adminPassword: newPassword.trim() }
        }));
        return { success: true, message: resJson.message };
      }
      return { success: false, message: resJson.message || 'Failed to update password' };
    } catch {
      return { success: false, message: 'Network error updating password.' };
    }
  };

  const adminLogout = () => {
    setAdminUser(null);
    setAdminToken(null);
    fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
  };

  const studentLogin = async (email: string, password: string): Promise<{ success: boolean; message?: string }> => {
    try {
      const res = await fetch('/api/student/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'include',
        body: JSON.stringify({ email, password })
      });
      const json = await res.json();
      if (json.success && json.user) {
        setStudentUser(json.user);
        setStudentToken(json.token || null);
        return { success: true };
      }
      return { success: false, message: json.message || 'Invalid credentials.' };
    } catch {
      return { success: false, message: 'Network error signing in.' };
    }
  };

  const studentRegister = async (payload: {
    fullName: string;
    email: string;
    phoneNumber: string;
    password: string;
    passwordConfirmation: string;
  }): Promise<{ success: boolean; message?: string; verificationToken?: string }> => {
    try {
      const res = await fetch('/api/student/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        credentials: 'include',
        body: JSON.stringify(payload)
      });
      const json = await res.json();
      if (json.success && json.user) {
        setStudentUser(json.user);
        setStudentToken(json.token || null);
        return {
          success: true,
          message: json.message,
          verificationToken: json.verificationToken
        };
      }
      return { success: false, message: json.message || 'Registration failed.' };
    } catch {
      return { success: false, message: 'Network error creating account.' };
    }
  };

  const studentLogout = async () => {
    setStudentUser(null);
    setStudentToken(null);
    await fetch('/api/student/logout', { method: 'POST', credentials: 'include' }).catch(() => {});
  };

  const applyStudentSession = (user: UserProfileRecord, token: string | null) => {
    setStudentUser(user);
    setStudentToken(token);
  };

  const applyAdminSession = (user: AdminUser, token: string | null) => {
    setAdminUser(user);
    setAdminToken(token);
  };

  // Submit enquiry
  const submitEnquiry = async (
    enquiryData: Omit<EnquiryRecord, 'id' | 'referenceNumber' | 'status' | 'submittedAt'>
  ): Promise<{ success: boolean; referenceNumber?: string; message?: string }> => {
    try {
      const res = await fetch('/api/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(enquiryData)
      });
      const json = await res.json();
      if (json.success) {
        await refreshData();
        return { success: true, referenceNumber: json.referenceNumber, message: json.message };
      }
      return { success: false, message: json.message };
    } catch {
      // Offline fallback
      const randomSuffix = Math.floor(1000 + Math.random() * 9000);
      const referenceNumber = `MNX-${new Date().getFullYear()}-${randomSuffix}`;
      const newEnq: EnquiryRecord = {
        id: `enq-${Date.now()}`,
        referenceNumber,
        ...enquiryData,
        status: 'New',
        submittedAt: new Date().toISOString().replace('T', ' ').substring(0, 19),
        adminNotes: ''
      };
      const updated = { ...data, enquiries: [newEnq, ...data.enquiries] };
      setData(updated);
      localStorage.setItem('menmex_db_cache', JSON.stringify(updated));
      return { success: true, referenceNumber };
    }
  };

  // Update enquiry status
  const updateEnquiryStatus = async (id: string, status: EnquiryStatus, adminNotes?: string): Promise<boolean> => {
    try {
      await fetch(`/api/enquiries/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status, adminNotes })
      });
      await refreshData();
      return true;
    } catch {
      const updatedEnquiries = data.enquiries.map(e => (e.id === id ? { ...e, status, adminNotes: adminNotes ?? e.adminNotes } : e));
      const updated = { ...data, enquiries: updatedEnquiries };
      setData(updated);
      localStorage.setItem('menmex_db_cache', JSON.stringify(updated));
      return true;
    }
  };

  // Contact submission
  const submitContact = async (
    contactData: Omit<ContactSubmission, 'id' | 'createdAt' | 'isRead'>
  ): Promise<{ success: boolean; message?: string }> => {
    try {
      const res = await fetch('/api/contacts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(contactData)
      });
      const json = await res.json();
      if (json.success) {
        await refreshData();
        return { success: true, message: json.message };
      }
      return { success: false, message: json.message };
    } catch {
      const newCnt: ContactSubmission = {
        id: `cnt-${Date.now()}`,
        ...contactData,
        createdAt: new Date().toISOString().replace('T', ' ').substring(0, 19),
        isRead: false
      };
      const updated = { ...data, contacts: [newCnt, ...data.contacts] };
      setData(updated);
      localStorage.setItem('menmex_db_cache', JSON.stringify(updated));
      return { success: true };
    }
  };

  const markContactRead = async (id: string, isRead: boolean): Promise<boolean> => {
    try {
      await fetch(`/api/contacts/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ isRead })
      });
      await refreshData();
      return true;
    } catch {
      const updatedContacts = data.contacts.map(c => (c.id === id ? { ...c, isRead } : c));
      const updated = { ...data, contacts: updatedContacts };
      setData(updated);
      localStorage.setItem('menmex_db_cache', JSON.stringify(updated));
      return true;
    }
  };

  // Articles
  const createArticle = async (article: Partial<EducationalArticle>): Promise<boolean> => {
    const newArt: EducationalArticle = {
      id: `art-${Date.now()}`,
      title: article.title || 'Untitled Publication',
      slug: (article.title || 'untitled').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)+/g, ''),
      category: article.category || 'Educational News',
      isOfficialAnnouncement: Boolean(article.isOfficialAnnouncement),
      officialSource: article.officialSource || 'MENMEX DIGITAL SOLUTION TEAM Educational Advisory',
      officialSourceUrl: article.officialSourceUrl || '',
      publishDate: new Date().toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
      readTime: article.readTime || '4 min read',
      excerpt: article.excerpt || '',
      content: article.content || '',
      featuredImage: article.featuredImage || '',
      tags: Array.isArray(article.tags) ? article.tags : ['Admissions', 'Updates'],
      author: article.author || 'Isaiah — MENMEX DIGITAL SOLUTION TEAM',
      views: 1
    };
    const updatedDb = { ...data, articles: [newArt, ...data.articles] };
    setData(updatedDb);
    localStorage.setItem('menmex_db_cache', JSON.stringify(updatedDb));

    try {
      await fetch('/api/articles', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(article)
      });
      await refreshData();
      return true;
    } catch {
      return true;
    }
  };

  const updateArticle = async (id: string, article: Partial<EducationalArticle>): Promise<boolean> => {
    const updatedArticles = data.articles.map(a => a.id === id ? { ...a, ...article } : a);
    const updatedDb = { ...data, articles: updatedArticles };
    setData(updatedDb);
    localStorage.setItem('mnx_db_cache', JSON.stringify(updatedDb));

    try {
      await fetch(`/api/articles/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(article)
      });
      await refreshData();
      return true;
    } catch {
      return true;
    }
  };

  const deleteArticle = async (id: string): Promise<boolean> => {
    const updatedArticles = data.articles.filter(a => a.id !== id);
    const updatedDb = { ...data, articles: updatedArticles };
    setData(updatedDb);
    localStorage.setItem('mnx_db_cache', JSON.stringify(updatedDb));

    try {
      await fetch(`/api/articles/${id}`, { method: 'DELETE' });
      await refreshData();
      return true;
    } catch {
      return true;
    }
  };

  // Projects
  const createProject = async (project: Partial<ProjectItem>): Promise<boolean> => {
    const newProj: ProjectItem = {
      id: `proj-${Date.now()}`,
      title: project.title || 'New Digital Solution',
      category: project.category || 'Web Application',
      description: project.description || '',
      image: project.image || '',
      status: project.status || 'Active / Live',
      externalUrl: project.externalUrl || '',
      technologies: Array.isArray(project.technologies) ? project.technologies : ['Web', 'Cloud'],
      impactMetric: project.impactMetric || ''
    };
    const updatedDb = { ...data, projects: [newProj, ...data.projects] };
    setData(updatedDb);
    localStorage.setItem('mnx_db_cache', JSON.stringify(updatedDb));

    try {
      await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(project)
      });
      await refreshData();
      return true;
    } catch {
      return true;
    }
  };

  const updateProject = async (id: string, project: Partial<ProjectItem>): Promise<boolean> => {
    const updatedProjects = data.projects.map(p => p.id === id ? { ...p, ...project } : p);
    const updatedDb = { ...data, projects: updatedProjects };
    setData(updatedDb);
    localStorage.setItem('mnx_db_cache', JSON.stringify(updatedDb));

    try {
      await fetch(`/api/projects/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(project)
      });
      await refreshData();
      return true;
    } catch {
      return true;
    }
  };

  const deleteProject = async (id: string): Promise<boolean> => {
    const updatedProjects = data.projects.filter(p => p.id !== id);
    const updatedDb = { ...data, projects: updatedProjects };
    setData(updatedDb);
    localStorage.setItem('mnx_db_cache', JSON.stringify(updatedDb));

    try {
      await fetch(`/api/projects/${id}`, { method: 'DELETE' });
      await refreshData();
      return true;
    } catch {
      return true;
    }
  };

  // Services
  const updateService = async (id: string, service: Partial<ServiceItem>): Promise<boolean> => {
    const updatedServices = data.services.map(s => s.id === id ? { ...s, ...service } : s);
    const updatedDb = { ...data, services: updatedServices };
    setData(updatedDb);
    localStorage.setItem('mnx_db_cache', JSON.stringify(updatedDb));

    try {
      await fetch(`/api/services/${id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(service)
      });
      await refreshData();
      return true;
    } catch {
      return true;
    }
  };

  // Founder
  const updateFounder = async (founder: Partial<FounderProfile>): Promise<boolean> => {
    const updatedFounder = { ...data.founder, ...founder };
    const updatedDb = { ...data, founder: updatedFounder };
    setData(updatedDb);
    localStorage.setItem('mnx_db_cache', JSON.stringify(updatedDb));

    try {
      await fetch('/api/founder', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(founder)
      });
      await refreshData();
      return true;
    } catch {
      return true;
    }
  };

  // Settings
  const updateSettings = async (settings: Partial<SiteSettings>): Promise<boolean> => {
    const updatedSettings: SiteSettings = {
      ...data.settings,
      ...settings,
      hero: {
        ...(data.settings?.hero || initialData.settings.hero),
        ...(settings.hero || {})
      },
      announcementBanner: {
        ...(data.settings?.announcementBanner || initialData.settings.announcementBanner),
        ...(settings.announcementBanner || {})
      },
      contactDetails: {
        ...(data.settings?.contactDetails || initialData.settings.contactDetails),
        ...(settings.contactDetails || {})
      },
      seoMeta: {
        ...(data.settings?.seoMeta || initialData.settings.seoMeta),
        ...(settings.seoMeta || {})
      }
    };
    const updatedDb: AppDatabase = { ...data, settings: updatedSettings };
    setData(updatedDb);
    localStorage.setItem('mnx_db_cache', JSON.stringify(updatedDb));

    try {
      await fetch('/api/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedSettings)
      });
      await refreshData();
      return true;
    } catch {
      return true;
    }
  };

  // Automation Settings
  const updateAutomationSettings = async (automation: Partial<AutomationSettings>): Promise<boolean> => {
    const updatedAutomation = {
      ...(data.settings?.automation || initialData.settings.automation!),
      ...automation
    };
    const updatedSettings = {
      ...data.settings,
      automation: updatedAutomation
    };
    const updatedDb: AppDatabase = { ...data, settings: updatedSettings };
    setData(updatedDb);
    localStorage.setItem('menmex_db_cache', JSON.stringify(updatedDb));

    try {
      const res = await authFetch('/api/settings/automation', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(automation)
      }, 'admin');
      if (!res.ok) {
        return false;
      }
      await refreshData();
      return true;
    } catch {
      return false;
    }
  };

  // Test Notification Dispatch
  const testNotificationDispatch = async (testMessage?: string): Promise<{ success: boolean; message: string; log?: NotificationLogItem }> => {
    try {
      const res = await authFetch('/api/notifications/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ testMessage })
      }, 'admin');
      const json = await res.json();
      if (!res.ok || !json.success) {
        return { success: false, message: json.message || 'Failed to dispatch test notification.' };
      }
      await refreshData();
      return { success: true, message: json.message || 'Test alert dispatched.', log: json.log };
    } catch (e: any) {
      return { success: false, message: e.message || 'Failed to dispatch test notification.' };
    }
  };

  // Reset
  const resetToInitialData = async (): Promise<boolean> => {
    try {
      await fetch('/api/reset-data', { method: 'POST' });
      await refreshData();
      return true;
    } catch {
      setData(initialData);
      localStorage.setItem('menmex_db_cache', JSON.stringify(initialData));
      return true;
    }
  };

  return (
    <AppContext.Provider
      value={{
        data,
        loading,
        activeTab,
        setActiveTab,
        goBack,
        documentCategories,
        documentServices,
        selectedDocumentCategoryId,
        setSelectedDocumentCategoryId,
        selectedAffidavitIdOrSlug,
        setSelectedAffidavitIdOrSlug,
        editingAffidavitAppId,
        setEditingAffidavitAppId,
        postLoginTab,
        setPostLoginTab,
        refreshDocumentCatalog,
        selectedArticle,
        setSelectedArticle,
        selectedServiceForEnquiry,
        setSelectedServiceForEnquiry,
        adminUser,
        adminToken,
        adminLogin,
        adminLogout,
        studentUser,
        studentToken,
        pendingPaymentRef,
        setPendingPaymentRef,
        pendingAffidavitPaymentRef,
        setPendingAffidavitPaymentRef,
        pendingResetToken,
        setPendingResetToken,
        pendingVerifyEmailToken,
        setPendingVerifyEmailToken,
        studentLogin,
        studentRegister,
        studentLogout,
        applyStudentSession,
        applyAdminSession,
        refreshStudentProfile,
        authFetch,
        submitEnquiry,
        updateEnquiryStatus,
        submitContact,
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
        searchQuery,
        setSearchQuery
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => {
  const context = useContext(AppContext);
  if (!context) {
    throw new Error('useApp must be used within an AppProvider');
  }
  return context;
};
