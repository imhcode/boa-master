'use client';

import { useAuth } from '@/lib/auth';
import { Sidebar } from '@/components/sidebar';
import { useRouter } from 'next/navigation';
import { useEffect } from 'react';

export function AdminLayout({ children }: { children: React.ReactNode }) {
  const { token, loading } = useAuth();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !token) {
      router.replace('/login');
    }
  }, [token, loading, router]);

  if (loading) return <div className="flex h-screen items-center justify-center">Loading...</div>;
  if (!token) return null;

  return (
    <div className="flex h-screen">
      <Sidebar />
      <main className="flex-1 overflow-auto bg-background p-6">{children}</main>
    </div>
  );
}
