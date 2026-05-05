'use client';

import { useEffect, useState } from 'react';
import { adminApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { AdminLayout } from '@/components/admin-layout';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

export default function BrainstormsPage() {
  const { token } = useAuth();
  const [items, setItems] = useState<any[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);

  const fetch = (p = page) => {
    if (!token) return;
    adminApi.listBrainstorms(token, { page: String(p), limit: '20' })
      .then(res => { setItems(res.items); setTotal(res.total); })
      .catch(console.error);
  };

  useEffect(() => { fetch(); }, [token]);

  return (
    <AdminLayout>
      <h2 className="mb-6 text-2xl font-bold">Brainstorms</h2>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Topic</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Turn</TableHead>
                <TableHead>Started</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {items.map(d => (
                <TableRow key={d.id}>
                  <TableCell className="max-w-xs truncate font-medium">{d.topic}</TableCell>
                  <TableCell><Badge variant={d.status === 'finished' ? 'outline' : 'default'}>{d.status}</Badge></TableCell>
                  <TableCell>{d.current_turn}/{d.max_turns}</TableCell>
                  <TableCell className="text-xs">{new Date(d.started_at).toLocaleDateString()}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
      <div className="mt-4 text-sm text-muted-foreground">{total} brainstorms</div>
    </AdminLayout>
  );
}
