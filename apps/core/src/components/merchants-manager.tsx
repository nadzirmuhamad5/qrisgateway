'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Card, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ArrowLeft, RefreshCw, Store, Eye, Ban } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { useToast } from '@/hooks/use-toast';

interface Merchant {
  id: string;
  email: string;
  name: string;
  status: string;
  trialEndsAt: string | null;
  createdAt: string;
  lastLoginAt: string | null;
}

export function MerchantsManager() {
  const router = useRouter();
  const { toast } = useToast();
  const [merchants, setMerchants] = useState<Merchant[]>([]);
  const [loading, setLoading] = useState(true);
  const [suspendTarget, setSuspendTarget] = useState<Merchant | null>(null);
  const [suspendLoading, setSuspendLoading] = useState(false);

  const loadMerchants = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/merchants');
      if (res.ok) {
        const data = await res.json();
        setMerchants(data.data);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadMerchants();
  }, [loadMerchants]);

  const handleSuspend = async () => {
    if (!suspendTarget) return;
    setSuspendLoading(true);
    try {
      const res = await fetch(`/api/admin/merchants/${suspendTarget.id}`, { method: 'DELETE' });
      if (res.ok) {
        toast({ title: '✅ Merchant suspended' });
        setSuspendTarget(null);
        loadMerchants();
      } else {
        toast({ title: 'Error', description: 'Failed to suspend', variant: 'destructive' });
      }
    } catch {
      toast({ title: 'Error', description: 'Network error', variant: 'destructive' });
    } finally {
      setSuspendLoading(false);
    }
  };

  const formatTime = (iso: string) =>
    new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      dateStyle: 'short',
      timeStyle: 'medium',
    }).format(new Date(iso));

  const statusBadge = (status: string) => {
    switch (status) {
      case 'active':
        return <Badge className="bg-green-100 text-green-800 hover:bg-green-100">{status}</Badge>;
      case 'trial':
        return <Badge className="bg-blue-100 text-blue-800 hover:bg-blue-100">{status}</Badge>;
      case 'expired':
        return <Badge className="bg-gray-100 text-gray-600 hover:bg-gray-100">{status}</Badge>;
      case 'suspended':
        return <Badge className="bg-red-100 text-red-800 hover:bg-red-100">{status}</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <header className="bg-black text-white border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-sm text-white/80 hover:text-white">
            <ArrowLeft className="w-4 h-4" />Dashboard
          </Link>
          <Button variant="ghost" size="sm" onClick={loadMerchants} disabled={loading} className="text-white/80 hover:text-white hover:bg-white/10">
            <RefreshCw className={`w-4 h-4 mr-1 ${loading ? 'animate-spin' : ''}`} />Refresh
          </Button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Merchants</h1>
            <p className="text-sm text-gray-600 mt-1">{merchants.length} registered merchants</p>
          </div>
        </div>

        <Card>
          <CardContent className="p-0">
            {loading ? (
              <div className="text-center py-12 text-sm text-gray-500">Loading...</div>
            ) : merchants.length === 0 ? (
              <div className="text-center py-12 text-sm text-gray-500">
                <Store className="w-8 h-8 mx-auto mb-2 text-gray-300" />
                No merchants registered yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-y text-xs uppercase tracking-wide text-gray-500">
                    <tr className="text-left">
                      <th className="px-3 py-2 font-medium">Email</th>
                      <th className="px-3 py-2 font-medium">Name</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 font-medium">Trial Ends</th>
                      <th className="px-3 py-2 font-medium">Registered</th>
                      <th className="px-3 py-2 font-medium">Last Login</th>
                      <th className="px-3 py-2 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {merchants.map((m) => (
                      <tr key={m.id} className="hover:bg-gray-50">
                        <td className="px-3 py-2 font-medium text-gray-900">{m.email}</td>
                        <td className="px-3 py-2 text-gray-700">{m.name || '—'}</td>
                        <td className="px-3 py-2">{statusBadge(m.status)}</td>
                        <td className="px-3 py-2 text-gray-500 text-xs">
                          {m.trialEndsAt ? formatTime(m.trialEndsAt) : '—'}
                        </td>
                        <td className="px-3 py-2 text-gray-500 text-xs">{formatTime(m.createdAt)}</td>
                        <td className="px-3 py-2 text-gray-500 text-xs">
                          {m.lastLoginAt ? formatTime(m.lastLoginAt) : 'Never'}
                        </td>
                        <td className="px-3 py-2">
                          <div className="flex gap-1">
                            <Button variant="ghost" size="sm" className="h-7 px-2 text-xs" asChild>
                              <Link href={`/merchants/${m.id}`}>
                                <Eye className="w-3.5 h-3.5 mr-1" />View
                              </Link>
                            </Button>
                            {m.status !== 'suspended' && (
                              <Dialog>
                                <DialogTrigger asChild>
                                  <Button variant="ghost" size="sm" className="h-7 px-2 text-xs text-red-600 hover:text-red-700"
                                    onClick={() => setSuspendTarget(m)}
                                  >
                                    <Ban className="w-3.5 h-3.5 mr-1" />Suspend
                                  </Button>
                                </DialogTrigger>
                                <DialogContent>
                                  <DialogHeader>
                                    <DialogTitle>Suspend Merchant</DialogTitle>
                                    <DialogDescription>
                                      Suspend <strong>{m.name || m.email}</strong>? They will lose access until reactivated.
                                    </DialogDescription>
                                  </DialogHeader>
                                  <DialogFooter>
                                    <Button variant="outline" onClick={() => setSuspendTarget(null)}>Cancel</Button>
                                    <Button variant="destructive" onClick={handleSuspend} disabled={suspendLoading}>
                                      {suspendLoading ? 'Suspending...' : 'Confirm'}
                                    </Button>
                                  </DialogFooter>
                                </DialogContent>
                              </Dialog>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
