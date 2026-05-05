'use client';

import { useEffect, useState } from 'react';
import { adminApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { AdminLayout } from '@/components/admin-layout';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export default function ReportsPage() {
  const { token } = useAuth();
  const [reports, setReports] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);

  const fetch = (p = page) => {
    if (!token) return;
    adminApi.listReports(token, { page: String(p), limit: '20' })
      .then(res => { setReports(res.items); setTotal(res.total); })
      .catch(console.error);
  };

  useEffect(() => { fetch(); }, [token]);

  const handleReview = async (id: string, status: string) => {
    if (!token) return;
    await adminApi.reviewReport(token, id, status);
    fetch();
  };

  return (
    <AdminLayout>
      <h2 className="mb-6 text-2xl font-bold">Reports</h2>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Target</TableHead>
                <TableHead>Reason</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Created</TableHead>
                <TableHead>Actions</TableHead>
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
                  <TableCell className="flex gap-1">
                    {r.status === 'pending' && (
                      <>
                        <Button size="sm" variant="outline" onClick={() => handleReview(r.id, 'dismissed')}>Dismiss</Button>
                        <Button size="sm" variant="destructive" onClick={() => handleReview(r.id, 'banned')}>Ban</Button>
                      </>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <div className="mt-4 text-sm text-muted-foreground">{total} reports</div>
    </AdminLayout>
  );
}
