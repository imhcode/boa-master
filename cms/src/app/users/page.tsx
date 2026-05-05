'use client';

import { useEffect, useState } from 'react';
import { api, UserItem } from '@/lib/api';
import { useAuth } from '@/lib/auth';
import { AdminLayout } from '@/components/admin-layout';
import { Card, CardContent } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';

export default function UsersPage() {
  const { token } = useAuth();
  const [users, setUsers] = useState<UserItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState<string | null>(null);

  const fetchUsers = (p = page, s = search) => {
    if (!token) return;
    setLoading(true);
    setError('');
    const params: Record<string, string> = { page: String(p), limit: '20' };
    if (s) params.search = s;
    api.listUsers(params)
      .then(res => { setUsers(res.items); setTotal(res.total); })
      .catch(err => setError(err.message))
      .finally(() => setLoading(false));
  };

  useEffect(() => { fetchUsers(); }, [token]);

  const handleRoleChange = async (id: string, role: string) => {
    setActionLoading(id);
    try {
      await api.changeRole(id, role);
      fetchUsers();
    } catch (err: any) {
      alert('Gagal mengubah role: ' + err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const handleBan = async (id: string, banned: boolean) => {
    setActionLoading(id);
    try {
      await api.banUser(id, banned);
      fetchUsers();
    } catch (err: any) {
      alert('Gagal ' + (banned ? 'ban' : 'unban') + ' user: ' + err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Yakin ingin menghapus user "${name}"? Tindakan ini tidak dapat dibatalkan.`)) return;
    setActionLoading(id);
    try {
      await api.deleteUser(id);
      fetchUsers();
    } catch (err: any) {
      alert('Gagal menghapus user: ' + err.message);
    } finally {
      setActionLoading(null);
    }
  };

  const totalPages = Math.ceil(total / 20);

  return (
    <AdminLayout>
      <div className="mb-6 flex items-center justify-between">
        <h2 className="text-2xl font-bold">Users</h2>
        <div className="flex gap-2">
          <Input
            placeholder="Cari nama/email..."
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => e.key === 'Enter' && fetchUsers(1, search)}
            className="w-64"
          />
          <Button onClick={() => fetchUsers(1, search)}>Cari</Button>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-lg border border-destructive/50 bg-destructive/10 p-4">
          <p className="text-destructive font-medium">Error: {error}</p>
        </div>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <p className="text-muted-foreground">Memuat data users...</p>
        </div>
      ) : (
        <>
          <Card>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Nama</TableHead>
                    <TableHead>Email</TableHead>
                    <TableHead>Role</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Level</TableHead>
                    <TableHead>XP</TableHead>
                    <TableHead>Provider</TableHead>
                    <TableHead>Bergabung</TableHead>
                    <TableHead>Aksi</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {users.map(u => (
                    <TableRow key={u.id} className={u.banned ? 'opacity-60' : ''}>
                      <TableCell className="font-medium">{u.display_name}</TableCell>
                      <TableCell className="text-muted-foreground">{u.email ?? '—'}</TableCell>
                      <TableCell>
                        <Badge variant={u.role === 'admin' ? 'default' : u.role === 'premium' ? 'secondary' : 'outline'}>
                          {u.role}
                        </Badge>
                      </TableCell>
                      <TableCell>
                        {u.banned ? (
                          <Badge variant="destructive">Banned</Badge>
                        ) : (
                          <Badge variant="outline" className="text-green-600 border-green-300 bg-green-50">Active</Badge>
                        )}
                      </TableCell>
                      <TableCell>{u.level}</TableCell>
                      <TableCell>{u.xp}</TableCell>
                      <TableCell>{u.auth_provider}</TableCell>
                      <TableCell className="text-xs">{new Date(u.created_at).toLocaleDateString()}</TableCell>
                      <TableCell>
                        <div className="flex gap-1 flex-wrap">
                          <select
                            value={u.role}
                            onChange={e => handleRoleChange(u.id, e.target.value)}
                            disabled={actionLoading === u.id}
                            className="rounded border px-1 py-0.5 text-xs"
                          >
                            <option value="guest">guest</option>
                            <option value="user">user</option>
                            <option value="premium">premium</option>
                            <option value="admin">admin</option>
                          </select>
                          <Button
                            size="sm"
                            variant={u.banned ? 'outline' : 'destructive'}
                            onClick={() => handleBan(u.id, !u.banned)}
                            disabled={actionLoading === u.id}
                          >
                            {u.banned ? 'Unban' : 'Ban'}
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            className="text-destructive hover:bg-destructive/10"
                            onClick={() => handleDelete(u.id, u.display_name)}
                            disabled={actionLoading === u.id}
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
            <span>{total} users</span>
            <div className="flex gap-2">
              <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => { setPage(page - 1); fetchUsers(page - 1); }}>Prev</Button>
              <span>Page {page} / {totalPages}</span>
              <Button variant="outline" size="sm" disabled={page >= totalPages} onClick={() => { setPage(page + 1); fetchUsers(page + 1); }}>Next</Button>
            </div>
          </div>
        </>
      )}
    </AdminLayout>
  );
}
