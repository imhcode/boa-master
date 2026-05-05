const API_BASE = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000';

interface FetchOpts extends RequestInit {
  token?: string;
}

async function apiFetch<T>(path: string, opts: FetchOpts = {}): Promise<T> {
  const { token, ...init } = opts;
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...init.headers,
    },
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`API ${res.status}: ${body}`);
  }
  return res.json();
}

// ── Auth ──
export const adminApi = {
  login: (email: string, password: string) =>
    apiFetch<{ access_token: string; user: any }>('/admin/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    }),

  // ── Dashboard ──
  getDashboard: (token: string) =>
    apiFetch<any>('/admin/dashboard', { token }),

  // ── Stats ──
  getModeDistribution: (token: string) =>
    apiFetch<any>('/admin/stats/modes', { token }),
  getCompletionRate: (token: string) =>
    apiFetch<any>('/admin/stats/completion', { token }),
  getScoreDistribution: (token: string) =>
    apiFetch<any>('/admin/stats/scores', { token }),
  getUserGrowth: (token: string, days?: number) =>
    apiFetch<any>(`/admin/stats/growth${days ? `?days=${days}` : ''}`, { token }),
  getPersonaPopularity: (token: string) =>
    apiFetch<any>('/admin/stats/personas', { token }),
  getEngagement: (token: string) =>
    apiFetch<any>('/admin/stats/engagement', { token }),
  getRetention: (token: string, days?: number) =>
    apiFetch<any>(`/admin/stats/retention${days ? `?days=${days}` : ''}`, { token }),

  // ── Users ──
  listUsers: (token: string, params?: Record<string, string>) =>
    apiFetch<any>(`/admin/users${params ? '?' + new URLSearchParams(params).toString() : ''}`, { token }),
  getUserDetail: (token: string, id: string) =>
    apiFetch<any>(`/admin/users/${id}`, { token }),
  banUser: (token: string, id: string, banned: boolean) =>
    apiFetch<any>(`/admin/users/${id}/ban`, { token, method: 'PATCH', body: JSON.stringify({ banned }) }),
  changeRole: (token: string, id: string, role: string) =>
    apiFetch<any>(`/admin/users/${id}/role`, { token, method: 'PATCH', body: JSON.stringify({ role }) }),
  resetLimits: (token: string, id: string) =>
    apiFetch<any>(`/admin/users/${id}/reset-limits`, { token, method: 'POST' }),
  deleteUser: (token: string, id: string) =>
    apiFetch<any>(`/admin/users/${id}`, { token, method: 'DELETE' }),

  // ── Debates ──
  listDebates: (token: string, params?: Record<string, string>) =>
    apiFetch<any>(`/admin/debates${params ? '?' + new URLSearchParams(params).toString() : ''}`, { token }),
  getDebateDetail: (token: string, id: string) =>
    apiFetch<any>(`/admin/debates/${id}`, { token }),
  forceEndDebate: (token: string, id: string) =>
    apiFetch<any>(`/admin/debates/${id}/force-end`, { token, method: 'POST' }),
  deleteDebate: (token: string, id: string) =>
    apiFetch<any>(`/admin/debates/${id}`, { token, method: 'DELETE' }),
  moderateTurn: (token: string, debateId: string, turnId: string) =>
    apiFetch<any>(`/admin/debates/${debateId}/turns/${turnId}/moderate`, { token, method: 'PATCH' }),

  // ── Brainstorms ──
  listBrainstorms: (token: string, params?: Record<string, string>) =>
    apiFetch<any>(`/admin/brainstorms${params ? '?' + new URLSearchParams(params).toString() : ''}`, { token }),

  // ── Config ──
  getAllConfig: (token: string) =>
    apiFetch<any>('/admin/config', { token }),
  setConfig: (token: string, key: string, value: any, description?: string) =>
    apiFetch<any>('/admin/config', { token, method: 'POST', body: JSON.stringify({ key, value, description }) }),

  // ── Feature Flags ──
  getFeatureFlags: (token: string) =>
    apiFetch<any>('/admin/features', { token }),
  setFeatureFlag: (token: string, key: string, enabled: boolean) =>
    apiFetch<any>('/admin/features', { token, method: 'PATCH', body: JSON.stringify({ key, enabled }) }),

  // ── Rate Limits ──
  getRateLimits: (token: string) =>
    apiFetch<any>('/admin/rate-limits', { token }),

  // ── Reports ──
  listReports: (token: string, params?: Record<string, string>) =>
    apiFetch<any>(`/admin/reports${params ? '?' + new URLSearchParams(params).toString() : ''}`, { token }),
  reviewReport: (token: string, id: string, status: string, adminNotes?: string) =>
    apiFetch<any>(`/admin/reports/${id}`, { token, method: 'PATCH', body: JSON.stringify({ status, adminNotes }) }),

  // ── Audit Logs ──
  getAuditLogs: (token: string, params?: Record<string, string>) =>
    apiFetch<any>(`/admin/audit-logs${params ? '?' + new URLSearchParams(params).toString() : ''}`, { token }),
};
