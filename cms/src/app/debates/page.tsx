'use client';

import { useEffect, useState } from 'react';
import { api, DebateItem } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { AdminLayout } from '@/components/admin-layout';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';

const MODE_COLORS: Record<string, string> = {
  '1v1': 'default',
  ally: 'secondary',
  multi: 'outline',
  brainstorm: 'secondary',
};

export default function DebatesPage() {
  const { token } = useAuth();
  const [debates, setDebates] = useState<DebateItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetchDebates = (p = page, s = statusFilter, q = search) => {
    if (!token) return;
    setLoading(true);
    setError('');
    const params: Record<string, string> = { page: String(p), limit: '20' };
    if (s) params.status = s;
    if (q) params.search = q;
    api.listDebates(params)
      .then(res => { setDebates(res.items); setTotal(res.total); })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchDebates(); }, [token]);

  const handleForceEnd = async (id: string) => {
    if (!confirm('Yakin ingin mengakhiri debat ini?')) return;
    setActionLoading(id);
    try {
      await api.forceEndDebate(id);
      fetchDebates();
    } catch (err: any) {
      alert('Gagal mengakhiri debat: ' + err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async (id: string, topic: string) => {
    if (!confirm(`Yakin ingin menghapus debat: "${topic}"?`)) return;
    setActionLoading(id);
    try {
      await api.deleteDebate(id);
      fetchDebates();
    } catch (err: any) {
      alert('Gagal menghapus debat: ' + err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const totalPages = Math.ceil(total / 20);

  return (
    <AdminLayout>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-2xl font-bold">Debates</h2>
        <div className="flex gap-2 flex-wrap">
          <Input
            placeholder="Cari topik..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && fetchDebates(1, statusFilter, search)}
            className="w-48"
          />
          <select
            value={statusFilter}
            onChange={e => { setStatusFilter(e.target.value); fetchDebates(1, e.target.value, search); }}
            className="rounded border px-2 py-1 text-sm"
          >
            <option value="">Semua Status</option>
            <option value="active">Active</option>
            <option value="finished">Finished</option>
            <option value="waiting">Waiting</option>
          </select>
          <Button onClick={() => fetchDebates(1, statusFilter, search)}>Cari</Button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-destructive/50 bg-destructive/10 p-4">
          <p className="text-destructive font-medium">Error: {error}</p>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <p className="text-muted-foreground">Memuat data debat...</p>
        </div>
      ) : (
        <>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Topik</TableHead>
                    <TableHead>Mode</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Turn</TableHead>
                    <TableHead>Dimulai</TableHead>
                    <TableHead>Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {debates.map(d => (
                    <TableRow key={d.id}>
                      <TableCell className="max-w-xs truncate font-medium">{d.topic}</TableCell>
                      <TableCell><Badge variant={(MODE_COLORS[d.mode] as any) || 'outline'}>{d.mode}</Badge></TableCell>
                      <TableCell>
                        <Badge variant={d.status === 'finished' ? 'outline' : d.status === 'active' ? 'default' : 'secondary'}>
                          {d.status}
                        </Badge>
                      </TableCell>
                      <TableCell>{d.current_turn}/{d.max_turns}</TableCell>
                      <TableCell className="text-xs">{new Date(d.started_at).toLocaleDateString()}</TableCell>
                      <TableCell>
                        <div className="flex gap-1 flex-wrap">
                          {d.status === 'active' && (
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => handleForceEnd(d.id)}
                              disabled={actionLoading === d.id}
                            >
                              End
                            </Button>
                          )}
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => window.open(`/debates/${d.id}`, '_blank')}
                          >
                            View
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-destructive hover:bg-destructive/10"
                            onClick={() => handleDelete(d.id, d.topic)}
                            disabled={actionLoading === d.id}
                          >
                            Hapus
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
            <span>{total} debates</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => { setPage(page - 1); fetchDebates(page - 1); }}>Prev</Button>
              <span>Page {page} / {totalPages}</span>
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => { setPage(page + 1); fetchDebates(page + 1); }}>Next</Button>
            </div>
          </div>
        </>
      )}
    </AdminLayout>
  );
}
