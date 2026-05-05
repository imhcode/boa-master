const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

// ── Helper: get current token from localStorage ──
function getToken(): string | null {
  if (typeof window === 'undefined') return null;
  return localStorage.getItem('admin_token');
}

// ── Typed fetch wrapper ──
async function apiFetch<T>(path: string, opts: RequestInit = {}): Promise<T> {
  const token = getToken();

  const res = await fetch(`${API_BASE}${path}`, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...opts.headers,
    },
  });

  // Auto-redirect to /login on 401
  if (res.status === 401) {
    if (typeof window !== 'undefined') {
      localStorage.removeItem('admin_token');
      localStorage.removeItem('admin_user');
      window.location.href = '/login';
    }
    throw new Error('Session expired. Please login again.');
  }

  if (!res.ok) {
    const body = await res.text();
    throw new Error(`API ${res.status}: ${body}`);
  }

  return res.json();
}

// ════════════════════════════════════════════════
//  Typed API methods
// ════════════════════════════════════════════════

// ── Types ──
export interface LoginResponse {
  access_token: string;
  user: { id: string; displayName: string; email: string; role: string };
}

export interface DashboardStats {
  totalUsers: number;
  totalDebates: number;
  totalBrainstorms: number;
  activeDebates: number;
  newUsersToday: number;
  newUsersThisMonth: number;
  debatesToday: number;
  debatesThisMonth: number;
  dau: number;
  mau: number;
  timestamp: string;
}

export interface PaginatedResponse<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface UserItem {
  id: string;
  display_name: string;
  email: string | null;
  role: string;
  banned: boolean;
  auth_provider: string;
  xp: number;
  level: number;
  created_at: string;
}

export interface UserDetail {
  user: UserItem;
  stats: {
    debatesCompleted: number;
    wins: number;
    avgScore: number;
    brainstormsCompleted: number;
  };
}

export interface DebateItem {
  id: string;
  topic: string;
  mode: string;
  status: string;
  current_turn: number;
  max_turns: number;
  started_at: string;
  user_id: string;
}

export interface DebateDetail {
  debate: DebateItem;
  agents: any[];
  turns: any[];
  scores: any;
  turnCount: number;
}

export interface ReportItem {
  id: string;
  target_type: string;
  target_id: string;
  reason: string;
  status: string;
  created_at: string;
  reported_by: string;
  admin_notes: string | null;
}

export interface AuditLogItem {
  id: string;
  action: string;
  target_type: string;
  target_id: string | null;
  admin_id: string;
  ip_address: string;
  metadata: any;
  created_at: string;
}

export interface ConfigItem {
  key: string;
  value: any;
  description: string | null;
  updatedAt: string;
}

export const api = {
  // ── Auth ──
  login: (email: string, password: string) =>
    apiFetch<LoginResponse>('/admin/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  // ── Dashboard ──
  getDashboard: () =>
    apiFetch<DashboardStats>('/admin/dashboard'),

  // ── Stats ──
  getModeDistribution: () =>
    apiFetch<any>('/admin/stats/modes'),
  getCompletionRate: () =>
    apiFetch<any>('/admin/stats/completion'),
  getScoreDistribution: () =>
    apiFetch<any>('/admin/stats/scores'),
  getUserGrowth: (days?: number) =>
    apiFetch<any>(`/admin/stats/growth${days ? `?days=${days}` : ''}`),
  getPersonaPopularity: () =>
    apiFetch<any>('/admin/stats/personas'),
  getEngagement: () =>
    apiFetch<any>('/admin/stats/engagement'),
  getRetention: (days?: number) =>
    apiFetch<any>(`/admin/stats/retention${days ? `?days=${days}` : ''}`),

  // ── Users ──
  listUsers: (params?: Record<string, string>) =>
    apiFetch<PaginatedResponse<UserItem>>(
      `/admin/users${params ? '?' + new URLSearchParams(params).toString() : ''}`
    ),
  getUserDetail: (id: string) =>
    apiFetch<UserDetail>(`/admin/users/${id}`),
  banUser: (id: string, banned: boolean) =>
    apiFetch<any>(`/admin/users/${id}/ban`, {
      method: 'PATCH',
      body: JSON.stringify({ banned }),
    }),
  changeRole: (id: string, role: string) =>
    apiFetch<any>(`/admin/users/${id}/role`, {
      method: 'PATCH',
      body: JSON.stringify({ role }),
    }),
  resetLimits: (id: string) =>
    apiFetch<any>(`/admin/users/${id}/reset-limits`, { method: 'POST' }),
  deleteUser: (id: string) =>
    apiFetch<any>(`/admin/users/${id}`, { method: 'DELETE' }),
  getUserDebates: (id: string) =>
    apiFetch<any>(`/admin/users/${id}/debates`),
  exportUsers: () =>
    apiFetch<Blob>('/admin/users/export', {
      headers: { Accept: 'text/csv' },
    }),

  // ── Debates ──
  listDebates: (params?: Record<string, string>) =>
    apiFetch<PaginatedResponse<DebateItem>>(
      `/admin/debates${params ? '?' + new URLSearchParams(params).toString() : ''}`
    ),
  getDebateDetail: (id: string) =>
    apiFetch<DebateDetail>(`/admin/debates/${id}`),
  forceEndDebate: (id: string) =>
    apiFetch<any>(`/admin/debates/${id}/force-end`, { method: 'POST' }),
  deleteDebate: (id: string) =>
    apiFetch<any>(`/admin/debates/${id}`, { method: 'DELETE' }),
  moderateTurn: (debateId: string, turnId: string) =>
    apiFetch<any>(`/admin/debates/${debateId}/turns/${turnId}/moderate`, {
      method: 'PATCH',
    }),
  exportDebate: (id: string) =>
    apiFetch<any>(`/admin/debates/${id}/export`),

  // ── Brainstorms ──
  listBrainstorms: (params?: Record<string, string>) =>
    apiFetch<PaginatedResponse<any>>(
      `/admin/brainstorms${params ? '?' + new URLSearchParams(params).toString() : ''}`
    ),
  getBrainstormDetail: (id: string) =>
    apiFetch<any>(`/admin/brainstorms/${id}`),
  forceEndBrainstorm: (id: string) =>
    apiFetch<any>(`/admin/brainstorms/${id}/force-end`, { method: 'POST' }),
  exportBrainstorm: (id: string) =>
    apiFetch<any>(`/admin/brainstorms/${id}/export`),

  // ── Reports ──
  listReports: (params?: Record<string, string>) =>
    apiFetch<PaginatedResponse<ReportItem>>(
      `/admin/reports${params ? '?' + new URLSearchParams(params).toString() : ''}`
    ),
  reviewReport: (id: string, status: string, adminNotes?: string) =>
    apiFetch<any>(`/admin/reports/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, adminNotes }),
    }),

  // ── Config ──
  getAllConfig: () =>
    apiFetch<ConfigItem[]>('/admin/config'),
  getConfig: (key: string) =>
    apiFetch<ConfigItem>(`/admin/config/${key}`),
  setConfig: (key: string, value: any, description?: string) =>
    apiFetch<any>('/admin/config', {
      method: 'POST',
      body: JSON.stringify({ key, value, description }),
    }),
  deleteConfig: (key: string) =>
    apiFetch<any>(`/admin/config/${key}`, { method: 'DELETE' }),

  // ── Feature Flags ──
  getFeatureFlags: () =>
    apiFetch<Record<string, boolean>>('/admin/features'),
  setFeatureFlag: (key: string, enabled: boolean) =>
    apiFetch<any>('/admin/features', {
      method: 'PATCH',
      body: JSON.stringify({ key, enabled }),
    }),

  // ── Rate Limits ──
  getRateLimits: () =>
    apiFetch<any>('/admin/rate-limits'),

  // ── Audit Logs ──
  getAuditLogs: (params?: Record<string, string>) =>
    apiFetch<PaginatedResponse<AuditLogItem>>(
      `/admin/audit-logs${params ? '?' + new URLSearchParams(params).toString() : ''}`
    ),
};
