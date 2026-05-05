'use client';

import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { AdminLayout } from '@/components/admin-layout';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';

interface BrainstormItem {
  id: string;
  topic: string;
  status: string;
  current_turn: number;
  max_turns: number;
  started_at: string;
}

export default function BrainstormsPage() {
  const { token } = useAuth();
  const [items, setItems] = useState<BrainstormItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetch = (p = page, s = search) => {
    if (!token) return;
    setLoading(true);
    setError('');
    const params: Record<string, string> = { page: String(p), limit: '20' };
    if (s) params.search = s;
    api.listBrainstorms(params)
      .then(res => { setItems(res.items); setTotal(res.total); })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetch(); }, [token]);

  const handleForceEnd = async (id: string) => {
    if (!confirm('Yakin ingin mengakhiri brainstorm ini?')) return;
    setActionLoading(id);
    try {
      await api.forceEndBrainstorm(id);
      fetch();
    } catch (err: any) {
      alert('Gagal mengakhiri brainstorm: ' + err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const totalPages = Math.ceil(total / 20);

  return (
    <AdminLayout>
      <div className="mb-6 flex items-center justify-between">
        <h2 className="text-2xl font-bold">Brainstorms</h2>
        <div className="flex gap-2">
          <Input
            placeholder="Cari topik..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && fetch(1, search)}
            className="w-48"
          />
          <Button onClick={() => fetch(1, search)}>Cari</Button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-destructive/50 bg-destructive/10 p-4">
          <p className="text-destructive font-medium">Error: {error}</p>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <p className="text-muted-foreground">Memuat data brainstorms...</p>
        </div>
      ) : (
        <>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Topik</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Turn</TableHead>
                    <TableHead>Dimulai</TableHead>
                    <TableHead>Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {items.map(d => (
                    <TableRow key={d.id}>
                      <TableCell className="max-w-xs truncate font-medium">{d.topic}</TableCell>
                      <TableCell>
                        <Badge variant={d.status === 'finished' ? 'outline' : 'default'}>
                          {d.status}
                        </Badge>
                      </TableCell>
                      <TableCell>{d.current_turn}/{d.max_turns}</TableCell>
                      <TableCell className="text-xs">{new Date(d.started_at).toLocaleDateString()}</TableCell>
                      <TableCell>
                        <div className="flex gap-1">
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
                          <Button size="sm" variant="outline" onClick={() => window.open(`/brainstorms/${d.id}`, '_blank')}>
                            View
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
            <span>{total} brainstorms</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => { setPage(page - 1); fetch(page - 1); }}>Prev</Button>
              <span>Page {page} / {totalPages}</span>
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => { setPage(page + 1); fetch(page + 1); }}>Next</Button>
            </div>
          </div>
        </>
      )}
    </AdminLayout>
  );
}
