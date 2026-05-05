'use client';

import { useEffect, useState } from 'react';
import { adminApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { AdminLayout } from '@/components/admin-layout';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';

export default function AuditLogsPage() {
  const { token } = useAuth();
  const [logs, setLogs] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);

  const fetch = (p = page) => {
    if (!token) return;
    adminApi.getAuditLogs(token, { page: String(p), limit: '20' })
      .then(res => { setLogs(res.items); setTotal(res.total); })
      .catch(console.error);
  };

  useEffect(() => { fetch(); }, [token]);

  return (
    <AdminLayout>
      <h2 className="mb-6 text-2xl font-bold">Audit Logs</h2>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Action</TableHead>
                <TableHead>Target</TableHead>
                <TableHead>Admin</TableHead>
                <TableHead>IP</TableHead>
                <TableHead>Metadata</TableHead>
                <TableHead>Time</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {logs.map(l => (
                <TableRow key={l.id}>
                  <TableCell><Badge variant="outline">{l.action}</Badge></TableCell>
                  <TableCell className="text-xs">{l.target_type}/{l.target_id?.slice(0, 8)}</TableCell>
                  <TableCell className="text-xs">{l.admin_id?.slice(0, 8)}</TableCell>
                  <TableCell className="text-xs">{l.ip_address}</TableCell>
                  <TableCell className="max-w-xs truncate text-xs">{l.metadata ? JSON.stringify(l.metadata) : '—'}</TableCell>
                  <TableCell className="text-xs">{new Date(l.created_at).toLocaleString()}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <div className="mt-4 text-sm text-muted-foreground">{total} logs</div>
    </AdminLayout>
  );
}
