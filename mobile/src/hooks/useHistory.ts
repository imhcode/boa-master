// ============================================================
// BY ONE AYO — useHistory Hook
// Fetch debate history from API with pagination & pull-to-refresh
// Supports both authenticated users and guest (via device_id)
// ============================================================

import { useCallback, useEffect, useRef, useState } from 'react';

import apiClient from '../utils/api';
import { useAuthStore } from '../store/authStore';

// ─── Types ──────────────────────────────────────────────────

export interface HistoryAgent {
  id: string;
  name: string;
  mode: string;
  alignment: number;
}

export interface HistoryScore {
  logic: number;
  defense: number;
  consistency: number;
  total: number;
  xp: number;
  badges: unknown[] | null;
  insights: unknown | null;
}

export interface HistoryDebate {
  id: string;
  topic: string;
  mode: string;
  status: string;
  currentTurn: number;
  maxTurns: number;
  startedAt: string;
  finishedAt: string | null;
  agents: HistoryAgent[];
  score: HistoryScore | null;
}

interface HistoryPagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}

interface HistoryResponse {
  debates: HistoryDebate[];
  pagination: HistoryPagination;
}

// ─── Device ID ──────────────────────────────────────────────

const DEVICE_ID_KEY = 'arena_device_id';

async function getOrCreateDeviceId(): Promise<string> {
  try {
    const AsyncStorage = require('@react-native-async-storage/async-storage').default;
    let deviceId = await AsyncStorage.getItem(DEVICE_ID_KEY);
    if (!deviceId) {
      deviceId = `dev_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
      await AsyncStorage.setItem(DEVICE_ID_KEY, deviceId);
    }
    return deviceId;
  } catch {
    // Fallback: generate ephemeral ID (guest history lost on app restart)
    return `eph_${Date.now()}`;
  }
}

// ─── Hook ───────────────────────────────────────────────────

interface UseHistoryReturn {
  debates: HistoryDebate[];
  loading: boolean;
  refreshing: boolean;
  loadingMore: boolean;
  error: string | null;
  canLoadMore: boolean;
  total: number;
  refresh: () => Promise<void>;
  loadMore: () => Promise<void>;
  retry: () => Promise<void>;
}

export function useHistory(): UseHistoryReturn {
  const [debates, setDebates] = useState<HistoryDebate[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pagination, setPagination] = useState<HistoryPagination>({
    page: 1,
    limit: 20,
    total: 0,
    totalPages: 0,
  });

  const mountedRef = useRef(true);

  useEffect(() => {
    mountedRef.current = true;
    refresh();
    return () => {
      mountedRef.current = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const fetchPage = useCallback(async (page: number): Promise<HistoryResponse> => {
    const isAuthenticated = useAuthStore.getState().isAuthenticated;

    if (isAuthenticated) {
      const res = await apiClient.get<HistoryResponse>(
        `/debate/history?page=${page}&limit=20`,
      );
      return res.data;
    } else {
      // Guest: use device_id
      const deviceId = await getOrCreateDeviceId();
      const res = await apiClient.get<HistoryResponse>(
        `/debate/history/public?device_id=${encodeURIComponent(deviceId)}&page=${page}&limit=20`,
        { skipAuth: true },
      );
      return res.data;
    }
  }, []);

  const refresh = useCallback(async () => {
    if (!mountedRef.current) return;
    setLoading(true);
    setError(null);

    try {
      const res = await fetchPage(1);
      if (!mountedRef.current) return;
      setDebates(res.debates);
      setPagination(res.pagination);
    } catch (err: any) {
      if (!mountedRef.current) return;
      setError(err?.message || 'Failed to load history');
    } finally {
      if (mountedRef.current) setLoading(false);
    }
  }, [fetchPage]);

  const loadMore = useCallback(async () => {
    if (loadingMore || pagination.page >= pagination.totalPages) return;

    if (!mountedRef.current) return;
    setLoadingMore(true);

    try {
      const nextPage = pagination.page + 1;
      const res = await fetchPage(nextPage);
      if (!mountedRef.current) return;
      setDebates((prev) => [...prev, ...res.debates]);
      setPagination(res.pagination);
    } catch {
      // Silently fail — user can retry via refresh
    } finally {
      if (mountedRef.current) setLoadingMore(false);
    }
  }, [loadingMore, pagination, fetchPage]);

  const onRefresh = useCallback(async () => {
    if (!mountedRef.current) return;
    setRefreshing(true);
    setError(null);

    try {
      const res = await fetchPage(1);
      if (!mountedRef.current) return;
      setDebates(res.debates);
      setPagination(res.pagination);
    } catch (err: any) {
      if (!mountedRef.current) return;
      setError(err?.message || 'Failed to refresh');
    } finally {
      if (mountedRef.current) setRefreshing(false);
    }
  }, [fetchPage]);

  return {
    debates,
    loading,
    refreshing,
    loadingMore,
    error,
    canLoadMore: pagination.page < pagination.totalPages,
    total: pagination.total,
    refresh,
    loadMore,
    retry: refresh,
  };
}
