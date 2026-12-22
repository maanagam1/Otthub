import type { AdminRoleType } from '../types';

export type AdminPermission =
  | 'dashboard'
  | 'content'
  | 'users'
  | 'requests'
  | 'homepage'
  | 'sources'
  | 'moderation'
  | 'notifications'
  | 'analytics'
  | 'roles'
  | 'settings'
  | 'security'
  | 'logs'
  | 'monetization'
  | 'payments'
  | 'chat_moderation'
  | 'copyright';

export const ADMIN_ROLE_META: Record<
  AdminRoleType,
  {
    label: string;
    shortLabel: string;
    description: string;
    badgeClass: string;
    permissions: AdminPermission[];
  }
> = {
  SUPER_ADMIN: {
    label: 'Super Admin',
    shortLabel: 'SUPER ADMIN',
    description: 'Full access to content, users, roles, system settings, security, backups, and audit logs.',
    badgeClass: 'bg-[#E50914]/20 text-[#FCA5A5] border-[#E50914]/40',
    permissions: [
      'dashboard',
      'content',
      'users',
      'requests',
      'homepage',
      'sources',
      'moderation',
      'notifications',
      'analytics',
      'roles',
      'settings',
      'security',
      'logs',
      'monetization',
      'payments',
      'chat_moderation',
      'copyright',
    ],
  },
  ADMIN: {
    label: 'Admin',
    shortLabel: 'ADMIN',
    description: 'Operational control across content, users, requests, homepage, streaming sources, and notifications.',
    badgeClass: 'bg-[#8B5CF6]/20 text-[#DDD6FE] border-[#8B5CF6]/40',
    permissions: [
      'dashboard',
      'content',
      'users',
      'requests',
      'homepage',
      'sources',
      'moderation',
      'notifications',
      'analytics',
      'logs',
      'monetization',
      'payments',
      'chat_moderation',
      'copyright',
    ],
  },
  CONTENT_MANAGER: {
    label: 'Content Manager',
    shortLabel: 'CONTENT',
    description: 'Add and edit movies, web series, episodes, posters, streaming sources, and homepage curation.',
    badgeClass: 'bg-sky-500/20 text-sky-300 border-sky-500/40',
    permissions: ['dashboard', 'content', 'requests', 'homepage', 'sources'],
  },
  USER_MANAGER: {
    label: 'User Manager',
    shortLabel: 'USERS',
    description: 'Manage user account statuses, view profiles, and review user reports.',
    badgeClass: 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40',
    permissions: ['dashboard', 'users', 'moderation'],
  },
  MODERATOR: {
    label: 'Moderator',
    shortLabel: 'MODERATOR',
    description: 'Moderate reviews, comments, and handle spam/abuse reports.',
    badgeClass: 'bg-amber-500/20 text-amber-300 border-amber-500/40',
    permissions: ['dashboard', 'moderation', 'chat_moderation'],
  },
  ANALYST: {
    label: 'Analyst',
    shortLabel: 'ANALYST',
    description: 'Read-only access to dashboard statistics, reports, and CSV exports.',
    badgeClass: 'bg-white/10 text-[#D4D4E4] border-white/20',
    permissions: ['dashboard', 'analytics'],
  },
};

export const ALL_ADMIN_ROLES: AdminRoleType[] = [
  'SUPER_ADMIN',
  'ADMIN',
  'CONTENT_MANAGER',
  'USER_MANAGER',
  'MODERATOR',
  'ANALYST',
];

export function hasAdminPermission(
  role: AdminRoleType | null,
  permission: AdminPermission
): boolean {
  if (!role) return false;
  return ADMIN_ROLE_META[role]?.permissions.includes(permission) ?? false;
}

/**
 * Safely exports tabular data to a downloadable CSV file (protects against CSV formula injection).
 */
export function exportRowsToCsv(filename: string, headers: string[], rows: Array<Array<string | number | boolean | null | undefined>>): void {
  const escapeCell = (raw: string | number | boolean | null | undefined): string => {
    const str = raw === null || raw === undefined ? '' : String(raw);
    // Neutralize formula injection in Excel/Sheets
    const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
    const escaped = safe.replace(/"/g, '""');
    return `"${escaped}"`;
  };

  const csvLines = [
    headers.map(escapeCell).join(','),
    ...rows.map((row) => row.map(escapeCell).join(',')),
  ];
  const blob = new Blob([csvLines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.endsWith('.csv') ? filename : `${filename}.csv`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
