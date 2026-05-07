'use client';

import { useState, useEffect, useCallback } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import {
  AreaChart, Area, BarChart, Bar, XAxis, YAxis, CartesianGrid,
  Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend,
} from 'recharts';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

async function apiFetch<T = any>(path: string): Promise<T> {
  const token = typeof window !== 'undefined' ? localStorage.getItem('admin_token') : null;
  const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
  });
  if (res.status === 401) { localStorage.removeItem('admin_token'); window.location.href = '/login'; throw new Error('Session expired'); }
  if (!res.ok) throw new Error(`API ${res.status}`);
  return res.json();
}

export default function AnalyticsPage() {
  const [growthTrends, setGrowthTrends] = useState<any>(null);
  const [funnel, setFunnel] = useState<any>(null);
  const [scoreDist, setScoreDist] = useState<any>(null);
  const [timeSeries, setTimeSeries] = useState<any>(null);
  const [userSegments, setUserSegments] = useState<any>(null);
  const [insights, setInsights] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchAll = async () => {
      setLoading(true);
      try {
        const [g, f, s, t, u, i] = await Promise.all([
          apiFetch('/admin/analytics/growth-trends'),
          apiFetch('/admin/analytics/funnel'),
          apiFetch('/admin/analytics/score-distribution'),
          apiFetch('/admin/analytics/debate-time-series'),
          apiFetch('/admin/analytics/user-segments'),
          apiFetch('/admin/analytics/ai-insights'),
        ]);
        setGrowthTrends(g);
        setFunnel(f);
        setScoreDist(s);
        setTimeSeries(t);
        setUserSegments(u);
        setInsights(i);
      } catch (err) {
        console.error('Analytics fetch failed:', err);
      } finally {
        setLoading(false);
      }
    };
    fetchAll();
  }, []);

  if (loading) {
    return <div className="flex items-center justify-center py-20 text-muted-foreground">Loading analytics...</div>;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Advanced Analytics</h1>
        <p className="text-muted-foreground">Deep insights into user behavior and platform performance</p>
      </div>

      {/* AI Insights */}
      {insights?.insights && (
        <Card>
          <CardHeader><CardTitle>🤖 AI Insights</CardTitle></CardHeader>
          <CardContent className="space-y-2">
            {insights.insights.map((ins: any, i: number) => (
              <div key={i} className={`flex items-start gap-2 rounded-md px-3 py-2 ${
                ins.severity === 'warning' ? 'bg-orange-50 text-orange-800' :
                ins.severity === 'success' ? 'bg-green-50 text-green-800' :
                'bg-blue-50 text-blue-800'
              }`}>
                <Badge variant={ins.severity === 'warning' ? 'destructive' : 'secondary'} className="text-xs shrink-0">
                  {ins.category}
                </Badge>
                <span className="text-sm">{ins.insight}</span>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      <div className="grid gap-6 md:grid-cols-2">
        {/* Growth Trends */}
        {growthTrends && (
          <Card>
            <CardHeader><CardTitle>📈 Growth Trends ({growthTrends.period})</CardTitle></CardHeader>
            <CardContent>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">New Users</p>
                  <p className="text-2xl font-bold">{growthTrends.users.current}</p>
                  <p className={`text-xs ${growthTrends.users.growthPct >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {growthTrends.users.growthPct >= 0 ? '↑' : '↓'} {Math.abs(growthTrends.users.growthPct)}% vs prev period
                  </p>
                </div>
                <div className="space-y-1">
                  <p className="text-sm text-muted-foreground">New Debates</p>
                  <p className="text-2xl font-bold">{growthTrends.debates.current}</p>
                  <p className={`text-xs ${growthTrends.debates.growthPct >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                    {growthTrends.debates.growthPct >= 0 ? '↑' : '↓'} {Math.abs(growthTrends.debates.growthPct)}% vs prev period
                  </p>
                </div>
              </div>
            </CardContent>
          </Card>
        )}

        {/* Funnel */}
        {funnel?.steps && (
          <Card>
            <CardHeader><CardTitle>🔀 User Funnel</CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-3">
                {funnel.steps.map((step: any, i: number) => (
                  <div key={i}>
                    <div className="flex justify-between text-sm mb-1">
                      <span>{step.name}</span>
                      <span className="text-muted-foreground">{step.count} ({step.pct}%)</span>
                    </div>
                    <div className="h-2 bg-muted rounded-full overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${step.pct}%`, backgroundColor: COLORS[i % COLORS.length] }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}

        {/* Debate Time Series */}
        {timeSeries?.daily && timeSeries.daily.length > 0 && (
          <Card className="md:col-span-2">
            <CardHeader><CardTitle>📊 Debates Over Time</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={timeSeries.daily}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Area type="monotone" dataKey="count" stroke="#3b82f6" fill="#3b82f6" fillOpacity={0.2} />
                </AreaChart>
              </ResponsiveContainer>
            </CardContent>
          </Card>
        )}

        {/* Score Distribution */}
        {scoreDist?.histogram && scoreDist.histogram.length > 0 && (
          <Card>
            <CardHeader><CardTitle>🎯 Score Distribution</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={250}>
                <BarChart data={scoreDist.histogram}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="range" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="count" fill="#8b5cf6" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
              {scoreDist.stats && (
                <div className="grid grid-cols-4 gap-2 mt-3 text-xs text-center">
                  <div><span className="text-muted-foreground">Avg</span><br /><b>{scoreDist.stats.avg}</b></div>
                  <div><span className="text-muted-foreground">Min</span><br /><b>{scoreDist.stats.min}</b></div>
                  <div><span className="text-muted-foreground">Max</span><br /><b>{scoreDist.stats.max}</b></div>
                  <div><span className="text-muted-foreground">StdDev</span><br /><b>{scoreDist.stats.stddev}</b></div>
                </div>
              )}
            </CardContent>
          </Card>
        )}

        {/* User Segments */}
        {userSegments?.segments && (
          <Card>
            <CardHeader><CardTitle>👥 User Segments</CardTitle></CardHeader>
            <CardContent>
              <ResponsiveContainer width="100%" height={250}>
                <PieChart>
                  <Pie
                    data={userSegments.segments}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={90}
                    dataKey="count"
                    nameKey="name"
                    label={({ name, pct }) => `${name} ${pct}%`}
                  >
                    {userSegments.segments.map((_: any, i: number) => (
                      <Cell key={i} fill={COLORS[i % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <div className="space-y-2 mt-2">
                {userSegments.segments.map((seg: any, i: number) => (
                  <div key={i} className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <span className="w-3 h-3 rounded-full" style={{ backgroundColor: COLORS[i % COLORS.length] }} />
                      <span>{seg.name}</span>
                      <span className="text-muted-foreground text-xs">({seg.description})</span>
                    </div>
                    <span className="font-medium">{seg.count}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        )}
      </div>
    </div>
  );
}
