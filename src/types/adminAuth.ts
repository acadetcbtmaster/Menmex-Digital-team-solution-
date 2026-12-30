export type AdminPermission =
  | 'view_overview'
  | 'manage_applications'
  | 'manage_users'
  | 'manage_services'
  | 'manage_payments'
  | 'manage_documents'
  | 'manage_content'
  | 'manage_automation'
  | 'site_settings';

export interface AdminPermissionDefinition {
  key: AdminPermission;
  label: string;
  description: string;
  group: 'Operations' | 'Catalogue & Finance' | 'Site & System';
}

export const ALL_ADMIN_PERMISSIONS: AdminPermission[] = [
  'view_overview',
  'manage_applications',
  'manage_users',
  'manage_services',
  'manage_payments',
  'manage_documents',
  'manage_content',
  'manage_automation',
  'site_settings'
];

export const ADMIN_PERMISSION_DEFINITIONS: AdminPermissionDefinition[] = [
  {
    key: 'view_overview',
    label: 'Dashboard Overview',
    description: 'View summary counts and quick navigation cards.',
    group: 'Operations'
  },
  {
    key: 'manage_applications',
    label: 'Process Applications & Enquiries',
    description: 'View, update, approve, release certificates, and handle enquiries & contact messages.',
    group: 'Operations'
  },
  {
    key: 'manage_users',
    label: 'Customer Accounts',
    description: 'View registered customer profiles and account details.',
    group: 'Operations'
  },
  {
    key: 'manage_services',
    label: 'Services & Universal Builder',
    description: 'Create or edit document services, pricing, images, and form fields.',
    group: 'Catalogue & Finance'
  },
  {
    key: 'manage_payments',
    label: 'Payments & Transactions',
    description: 'Inspect, verify, and manage customer payments and receipts.',
    group: 'Catalogue & Finance'
  },
  {
    key: 'manage_documents',
    label: 'Documents & Templates',
    description: 'Manage generated documents and automated PDF templates.',
    group: 'Catalogue & Finance'
  },
  {
    key: 'manage_content',
    label: 'Website Content & Founder Profile',
    description: 'Publish educational news/articles, manage projects, and edit founder info.',
    group: 'Site & System'
  },
  {
    key: 'manage_automation',
    label: 'Email Automation & Alerts',
    description: 'Configure notification recipient emails, phone push alerts, and test alerts.',
    group: 'Site & System'
  },
  {
    key: 'site_settings',
    label: 'Site & Contact Settings',
    description: 'Edit contact phone, email, address, branding, and SEO settings.',
    group: 'Site & System'
  }
];

export const ADMIN_ROLE_PRESETS: {
  id: string;
  label: string;
  description: string;
  permissions: AdminPermission[];
}[] = [
  {
    id: 'application_processor',
    label: 'Application Processor',
    description: 'Handles applications, certificates, enquiries, and views customers.',
    permissions: ['view_overview', 'manage_applications', 'manage_users', 'manage_documents']
  },
  {
    id: 'finance_officer',
    label: 'Payments & Finance Officer',
    description: 'Verifies payments and monitors application payment statuses.',
    permissions: ['view_overview', 'manage_payments', 'manage_applications']
  },
  {
    id: 'content_manager',
    label: 'Content & Services Manager',
    description: 'Manages document services, pricing, articles, and portfolio.',
    permissions: ['view_overview', 'manage_services', 'manage_documents', 'manage_content']
  },
  {
    id: 'support_agent',
    label: 'Support Officer',
    description: 'Responds to enquiries, contact messages, and checks customer orders.',
    permissions: ['view_overview', 'manage_applications', 'manage_users']
  }
];

export interface AdminAccountPublic {
  id: string;
  adminCode?: string;
  fullName: string;
  username: string;
  email: string;
  roleLabel: string;
  isSuperAdmin: boolean;
  permissions: AdminPermission[];
  isActive: boolean;
  lastLoginAt: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export function normalizePermissions(input: unknown): AdminPermission[] {
  if (!Array.isArray(input)) return ['view_overview'];
  const allowed = new Set<string>(ALL_ADMIN_PERMISSIONS);
  const out = new Set<AdminPermission>(['view_overview']);
  for (const item of input) {
    if (typeof item === 'string' && allowed.has(item)) {
      out.add(item as AdminPermission);
    }
  }
  return Array.from(out);
}
