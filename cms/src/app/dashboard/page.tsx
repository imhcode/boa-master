'use client';

import { useEffect, useState } from 'react';
import { api, DashboardStats } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { AdminLayout } from '@/components/admin-layout';
import { Users, Swords, Lightbulb, Activity, TrendingUp, Clock } from 'lucide-react';

export default function DashboardPage() {
  const { token } = useAuth();
  const [data, setData] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!token) return;
    api.getDashboard()
      .then(setData)
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  }, [token]);

  if (loading) return <AdminLayout><div className="flex items-center justify-center py-20"><p className="text-muted-foreground">Loading dashboard...</p></div></AdminLayout>;
  if (error) return <AdminLayout><div className="rounded-lg border border-destructive/50 bg-destructive/10 p-6"><p className="text-destructive font-medium">Error: {error}</p><p className="text-sm text-muted-foreground mt-1">Pastikan backend berjalan di {process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}</p></div></AdminLayout>;

  const stats = [
    { label: 'Total Users', value: data?.totalUsers ?? 0, icon: Users },
    { label: 'DAU / MAU', value: `${data?.dau ?? 0} / ${data?.mau ?? 0}`, icon: Activity },
    { label: 'Total Debates', value: data?.totalDebates ?? 0, icon: Swords },
    { label: 'Brainstorms', value: data?.totalBrainstorms ?? 0, icon: Lightbulb },
    { label: 'New Users Today', value: data?.newUsersToday ?? 0, icon: TrendingUp },
    { label: 'Debates Today', value: data?.debatesToday ?? 0, icon: Clock },
  ];

  return (
    <AdminLayout>
      <h2 className="mb-6 text-2xl font-bold">Dashboard</h2>
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {stats.map(s => (
          <Card key={s.label}>
            <CardHeader className="flex flex-row items-center justify-between pb-2">
              <CardTitle className="text-sm font-medium text-muted-foreground">{s.label}</CardTitle>
              <s.icon className="h-4 w-4 text-muted-foreground" />
            </CardHeader>
            <CardContent>
              <div className="text-2xl font-bold">{s.value}</div>
            </CardContent>
          </Card>
        ))}
      </div>
      {data && (
        <div className="mt-6 grid gap-4 md:grid-cols-2">
          <Card>
            <CardHeader><CardTitle className="text-base">Monthly Overview</CardTitle></CardHeader>
            <CardContent>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between"><span>New Users (Month)</span><span className="font-medium">{data.newUsersThisMonth}</span></div>
                <div className="flex justify-between"><span>Debates (Month)</span><span className="font-medium">{data.debatesThisMonth}</span></div>
                <div className="flex justify-between"><span>Active Now</span><span className="font-medium">{data.activeDebates}</span></div>
              </div>
            </CardContent>
          </Card>
        </div>
      )}
    </AdminLayout>
  );
}
