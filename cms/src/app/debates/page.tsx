'use client';

import { useEffect, useState } from 'react';
import { adminApi } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { AdminLayout } from '@/components/admin-layout';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';

interface DebateItem {
  id: string;
  topic: string;
  mode: string;
  status: string;
  current_turn: number;
  max_turns: number;
  started_at: string;
}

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
  const [loading, setLoading] = useState(true);

  const fetchDebates = (p = page) => {
    if (!token) return;
    setLoading(true);
    adminApi.listDebates(token, { page: String(p), limit: '20' })
      .then(res => { setDebates(res.items); setTotal(res.total); })
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchDebates(); }, [token]);

  const totalPages = Math.ceil(total / 20);

  return (
    <AdminLayout>
      <h2 className="mb-6 text-2xl font-bold">Debates</h2>
      <Card>
        <CardContent className="p-0">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Topic</TableHead>
                <TableHead>Mode</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Turn</TableHead>
                <TableHead>Started</TableHead>
                <TableHead>Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {debates.map(d => (
                <TableRow key={d.id}>
                  <TableCell className="max-w-xs truncate font-medium">{d.topic}</TableCell>
                  <TableCell><Badge variant={MODE_COLORS[d.mode] as any || 'outline'}>{d.mode}</Badge></TableCell>
                  <TableCell>
                    <Badge variant={d.status === 'finished' ? 'outline' : d.status === 'active' ? 'default' : 'secondary'}>
                      {d.status}
                    </Badge>
                  </TableCell>
                  <TableCell>{d.current_turn}/{d.max_turns}</TableCell>
                  <TableCell className="text-xs">{new Date(d.started_at).toLocaleDateString()}</TableCell>
                  <TableCell className="flex gap-1">
                    {d.status === 'active' && (
                      <Button size="sm" variant="destructive" onClick={async () => {
                        if (token) { await adminApi.forceEndDebate(token, d.id); fetchDebates(); }
                      }}>End</Button>
                    )}
                    <Button size="sm" variant="outline" onClick={() => window.open(`/debates/${d.id}`, '_blank')}>View</Button>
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
          <span>Page {page}/{totalPages}</span>
          <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => { setPage(page + 1); fetchDebates(page + 1); }}>Next</Button>
        </div>
      </div>
    </AdminLayout>
  );
}
