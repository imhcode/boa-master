'use client';

import { useEffect, useState } from 'react';
import { adminApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { AdminLayout } from '@/components/admin-layout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function ConfigPage() {
  const { token } = useAuth();
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [config, setConfig] = useState<any[]>([]);

  useEffect(() => {
    if (!token) return;
    adminApi.getFeatureFlags(token).then(setFlags).catch(console.error);
    adminApi.getAllConfig(token).then(setConfig).catch(console.error);
  }, [token]);

  const toggleFlag = async (key: string, enabled: boolean) => {
    if (!token) return;
    await adminApi.setFeatureFlag(token, key, enabled);
    setFlags(prev => ({ ...prev, [key]: enabled }));
  };

  return (
    <AdminLayout>
      <h2 className="mb-6 text-2xl font-bold">Config & Feature Flags</h2>

      <Card className="mb-6">
        <CardHeader><CardTitle className="text-base">Feature Flags</CardTitle></CardHeader>
        <CardContent>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {Object.entries(flags).map(([key, enabled]) => (
              <div key={key} className="flex items-center justify-between rounded-lg border p-3">
                <span className="text-sm font-medium">{key}</span>
                <button
                  onClick={() => toggleFlag(key, !enabled)}
                  className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                    enabled ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
                  }`}
                >
                  {enabled ? 'ON' : 'OFF'}
                </button>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader><CardTitle className="text-base">System Config</CardTitle></CardHeader>
        <CardContent>
          <div className="space-y-2">
            {config.map(c => (
              <div key={c.key} className="flex items-center justify-between rounded-lg border p-3">
                <div>
                  <div className="text-sm font-medium">{c.key}</div>
                  {c.description && <div className="text-xs text-muted-foreground">{c.description}</div>}
                </div>
                <pre className="max-w-xs truncate text-xs">{JSON.stringify(c.value)}</pre>
              </div>
            ))}
          </div>
        </CardContent>
      </Card>
    </AdminLayout>
  );
}
