'use client';

import { useEffect, useState } from 'react';
import { api, ReportItem } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { AdminLayout } from '@/components/admin-layout';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export default function ReportsPage() {
  const { token } = useAuth();
  const [reports, setReports] = useState<ReportItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetch = (p = page, s = statusFilter) => {
    if (!token) return;
    setLoading(true);
    setError('');
    const params: Record<string, string> = { page: String(p), limit: '20' };
    if (s) params.status = s;
    api.listReports(params)
      .then(res => { setReports(res.items); setTotal(res.total); })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetch(); }, [token]);

  const handleReview = async (id: string, status: string) => {
    setActionLoading(id);
    try {
      await api.reviewReport(id, status);
      fetch();
    } catch (err: any) {
      alert('Gagal mereview laporan: ' + err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const totalPages = Math.ceil(total / 20);

  return (
    <AdminLayout>
      <div className="mb-6 flex items-center justify-between">
        <h2 className="text-2xl font-bold">Reports</h2>
        <select
          value={statusFilter}
          onChange={e => { setStatusFilter(e.target.value); fetch(1, e.target.value); }}
          className="rounded border px-2 py-1 text-sm"
        >
          <option value="">Semua Status</option>
          <option value="pending">Pending</option>
          <option value="dismissed">Dismissed</option>
          <option value="banned">Banned</option>
        </select>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-destructive/50 bg-destructive/10 p-4">
          <p className="text-destructive font-medium">Error: {error}</p>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <p className="text-muted-foreground">Memuat laporan...</p>
        </div>
      ) : (
        <>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Target</TableHead>
                    <TableHead>Alasan</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Dibuat</TableHead>
                    <TableHead>Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {reports.map(r => (
                    <TableRow key={r.id}>
                      <TableCell className="font-medium">{r.target_type}/{r.target_id.slice(0, 8)}</TableCell>
                      <TableCell><Badge variant="outline">{r.reason}</Badge></TableCell>
                      <TableCell>
                        <Badge variant={r.status === 'pending' ? 'default' : r.status === 'banned' ? 'destructive' : 'secondary'}>
                          {r.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs">{new Date(r.created_at).toLocaleDateString()}</TableCell>
                      <TableCell>
                        <div className="flex gap-1">
                          {r.status === 'pending' && (
                            <>
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={() => handleReview(r.id, 'dismissed')}
                                disabled={actionLoading === r.id}
                              >
                                Dismiss
                              </Button>
                              <Button
                                size="sm"
                                variant="destructive"
                                onClick={() => handleReview(r.id, 'banned')}
                                disabled={actionLoading === r.id}
                              >
                                Ban
                              </Button>
                            </>
                          )}
                          {r.status !== 'pending' && (
                            <span className="text-xs text-muted-foreground">Sudah direview</span>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
            <span>{total} laporan</span>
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
