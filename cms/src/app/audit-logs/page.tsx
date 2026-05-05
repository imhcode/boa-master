'use client';

import { useEffect, useState } from 'react';
import { api, AuditLogItem } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { AdminLayout } from '@/components/admin-layout';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';

export default function AuditLogsPage() {
  const { token } = useAuth();
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [actionFilter, setActionFilter] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetch = (p = page, a = actionFilter) => {
    if (!token) return;
    setLoading(true);
    setError('');
    const params: Record<string, string> = { page: String(p), limit: '20' };
    if (a) params.action = a;
    api.getAuditLogs(params)
      .then(res => { setLogs(res.items); setTotal(res.total); })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetch(); }, [token]);

  const totalPages = Math.ceil(total / 20);

  return (
    <AdminLayout>
      <div className="mb-6 flex items-center justify-between">
        <h2 className="text-2xl font-bold">Audit Logs</h2>
        <div className="flex gap-2">
          <Input
            placeholder="Filter aksi..."
            value={actionFilter}
            onChange={e => setActionFilter(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && fetch(1, actionFilter)}
            className="w-48"
          />
          <Button onClick={() => fetch(1, actionFilter)}>Filter</Button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-destructive/50 bg-destructive/10 p-4">
          <p className="text-destructive font-medium">Error: {error}</p>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <p className="text-muted-foreground">Memuat audit logs...</p>
        </div>
      ) : (
        <>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Aksi</TableHead>
                    <TableHead>Target</TableHead>
                    <TableHead>Admin</TableHead>
                    <TableHead>IP</TableHead>
                    <TableHead>Metadata</TableHead>
                    <TableHead>Waktu</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {logs.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground py-8">
                        Tidak ada audit log.
                      </TableCell>
                    </TableRow>
                  ) : (
                    logs.map(l => (
                      <TableRow key={l.id}>
                        <TableCell><Badge variant="outline">{l.action}</Badge></TableCell>
                        <TableCell className="text-xs">{l.target_type}/{l.target_id?.slice(0, 8)}</TableCell>
                        <TableCell className="text-xs">{l.admin_id?.slice(0, 8)}</TableCell>
                        <TableCell className="text-xs">{l.ip_address}</TableCell>
                        <TableCell className="max-w-xs truncate text-xs">{l.metadata ? JSON.stringify(l.metadata) : '—'}</TableCell>
                        <TableCell className="text-xs">{new Date(l.created_at).toLocaleString()}</TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
          <div className="mt-4 flex items-center justify-between text-sm text-muted-foreground">
            <span>{total} logs</span>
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
