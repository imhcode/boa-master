'use client';

import { useEffect, useState } from 'react';
import { api, ConfigItem } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { AdminLayout } from '@/components/admin-layout';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';

export default function ConfigPage() {
  const { token } = useAuth();
  const [flags, setFlags] = useState<Record<string, boolean>>({});
  const [config, setConfig] = useState<ConfigItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [flagLoading, setFlagLoading] = useState<string | null>(null);

  // Add new config form state
  const [newKey, setNewKey] = useState('');
  const [newValue, setNewValue] = useState('');
  const [newDesc, setNewDesc] = useState('');

  const fetchAll = () => {
    if (!token) return;
    setLoading(true);
    setError('');
    Promise.all([
      api.getFeatureFlags().catch(() => ({})),
      api.getAllConfig().catch(() => []),
    ])
      .then(([f, c]) => {
        setFlags(f);
        setConfig(c);
      })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchAll(); }, [token]);

  const toggleFlag = async (key: string, enabled: boolean) => {
    setFlagLoading(key);
    try {
      await api.setFeatureFlag(key, enabled);
      setFlags(prev => ({ ...prev, [key]: enabled }));
    } catch (err: any) {
      alert('Gagal mengubah feature flag: ' + err.message);
    } finally {
      setFlagLoading(null);
    }
  };

  const addConfig = async () => {
    if (!newKey.trim() || !newValue.trim()) {
      alert('Key dan value harus diisi');
      return;
    }
    try {
      let parsedValue: any = newValue;
      try { parsedValue = JSON.parse(newValue); } catch { /* keep as string */ }
      await api.setConfig(newKey.trim(), parsedValue, newDesc.trim() || undefined);
      setNewKey('');
      setNewValue('');
      setNewDesc('');
      fetchAll();
    } catch (err: any) {
      alert('Gagal menambah config: ' + err.message);
    }
  };

  const deleteConfig = async (key: string) => {
    if (!confirm(`Yakin ingin menghapus config "${key}"?`)) return;
    try {
      await api.deleteConfig(key);
      fetchAll();
    } catch (err: any) {
      alert('Gagal menghapus config: ' + err.message);
    }
  };

  if (loading) return <AdminLayout><div className="flex items-center justify-center py-20"><p className="text-muted-foreground">Memuat konfigurasi...</p></div></AdminLayout>;
  if (error) return <AdminLayout><div className="rounded-lg border border-destructive/50 bg-destructive/10 p-4"><p className="text-destructive font-medium">Error: {error}</p></div></AdminLayout>;

  return (
    <AdminLayout>
      <h2 className="mb-6 text-2xl font-bold">Config & Feature Flags</h2>

      {/* Feature Flags */}
      <Card className="mb-6">
        <CardHeader><CardTitle className="text-base">Feature Flags</CardTitle></CardHeader>
        <CardContent>
          {Object.keys(flags).length === 0 ? (
            <p className="text-sm text-muted-foreground">Tidak ada feature flags.</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {Object.entries(flags).map(([key, enabled]) => (
                <div key={key} className="flex items-center justify-between rounded-lg border p-3">
                  <span className="text-sm font-medium">{key}</span>
                  <button
                    onClick={() => toggleFlag(key, !enabled)}
                    disabled={flagLoading === key}
                    className={`rounded-full px-3 py-1 text-xs font-medium transition-colors ${
                      enabled ? 'bg-green-100 text-green-800' : 'bg-gray-100 text-gray-600'
                    } disabled:opacity-50`}
                  >
                    {flagLoading === key ? '...' : enabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Add Config */}
      <Card className="mb-6">
        <CardHeader><CardTitle className="text-base">Tambah Config Baru</CardTitle></CardHeader>
        <CardContent>
          <div className="flex gap-2 flex-wrap">
            <Input
              placeholder="Key"
              value={newKey}
              onChange={e => setNewKey(e.target.value)}
              className="w-40"
            />
            <Input
              placeholder="Value (JSON atau string)"
              value={newValue}
              onChange={e => setNewValue(e.target.value)}
              className="w-56"
            />
            <Input
              placeholder="Deskripsi (opsional)"
              value={newDesc}
              onChange={e => setNewDesc(e.target.value)}
              className="w-48"
            />
            <Button onClick={addConfig}>Tambah</Button>
          </div>
        </CardContent>
      </Card>

      {/* System Config */}
      <Card>
        <CardHeader><CardTitle className="text-base">System Config</CardTitle></CardHeader>
        <CardContent>
          {config.length === 0 ? (
            <p className="text-sm text-muted-foreground">Tidak ada konfigurasi.</p>
          ) : (
            <div className="space-y-2">
              {config.map(c => (
                <div key={c.key} className="flex items-center justify-between rounded-lg border p-3">
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-medium">{c.key}</div>
                    {c.description && <div className="text-xs text-muted-foreground">{c.description}</div>}
                  </div>
                  <div className="flex items-center gap-2">
                    <pre className="max-w-xs truncate text-xs bg-muted px-2 py-1 rounded">{JSON.stringify(c.value)}</pre>
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-destructive hover:bg-destructive/10"
                      onClick={() => deleteConfig(c.key)}
                    >
                      Hapus
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </AdminLayout>
  );
}
