'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { ArrowLeft, RefreshCw, Store, ExternalLink } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';

interface MerchantDetailData {
  id: string;
  email: string;
  name: string;
  status: string;
  trialEndsAt: string | null;
  emailVerifiedAt: string | null;
  lastLoginAt: string | null;
  failedAttempts: number;
  lockedUntil: string | null;
  createdAt: string;
  updatedAt: string;
  stats: {
    totalTransactions: number;
    totalPaidAmount: number;
    pendingTransactions: number;
    activeApiKeys: number;
  };
  currentSubscription: {
    id: string;
    planName: string;
    status: string;
    startedAt: string;
    expiresAt: string;
  } | null;
}

export function MerchantDetail({ merchantId }: { merchantId: string }) {
  const router = useRouter();
  const { toast } = useToast();
  const [merchant, setMerchant] = useState<MerchantDetailData | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Edit form state
  const [editName, setEditName] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editStatus, setEditStatus] = useState('active');
  const [editTrialEnd, setEditTrialEnd] = useState('');
  const [editPassword, setEditPassword] = useState('');
  const [editOpen, setEditOpen] = useState(false);

  // Suspend confirmation
  const [suspendOpen, setSuspendOpen] = useState(false);
  const [suspendLoading, setSuspendLoading] = useState(false);

  const fetchMerchant = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/merchants/${merchantId}`);
      if (res.ok) {
        const data = await res.json();
        setMerchant(data.data);
        // Populate edit form
        setEditName(data.data.name);
        setEditEmail(data.data.email);
        setEditStatus(data.data.status);
        setEditTrialEnd(
          data.data.trialEndsAt
            ? new Date(data.data.trialEndsAt).toISOString().slice(0, 16)
            : '',
        );
      } else if (res.status === 404) {
        toast({ title: 'Merchant not found', variant: 'destructive' });
        router.push('/merchants');
      }
    } catch (err) {
      console.error(err);
      toast({ title: 'Failed to load merchant', variant: 'destructive' });
    } finally {
      setLoading(false);
    }
  }, [merchantId, router, toast]);

  useEffect(() => {
    fetchMerchant();
  }, [fetchMerchant]);

  const handleSave = async () => {
    setSaving(true);
    try {
      const body: Record<string, unknown> = {
        name: editName,
        email: editEmail,
        status: editStatus,
      };
      if (editTrialEnd) {
        body.trialEndsAt = new Date(editTrialEnd).toISOString();
      } else {
        body.trialEndsAt = null;
      }
      if (editPassword) {
        body.password = editPassword;
      }

      const res = await fetch(`/api/admin/merchants/${merchantId}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });

      if (!res.ok) {
        const err = await res.json();
        toast({
          title: 'Error',
          description: err.details?.[0]?.message || err.error || 'Failed to update',
          variant: 'destructive',
        });
        return;
      }

      toast({ title: '✅ Merchant updated successfully' });
      setEditOpen(false);
      setEditPassword('');
      fetchMerchant();
    } catch (err) {
      toast({ title: 'Error', description: 'Network error', variant: 'destructive' });
    } finally {
      setSaving(false);
    }
  };

  const handleSuspend = async () => {
    setSuspendLoading(true);
    try {
      const res = await fetch(`/api/admin/merchants/${merchantId}`, { method: 'DELETE' });
      if (res.ok) {
        toast({ title: '✅ Merchant suspended' });
        setSuspendOpen(false);
        fetchMerchant();
      } else {
        toast({ title: 'Error', description: 'Failed to suspend', variant: 'destructive' });
      }
    } catch {
      toast({ title: 'Error', description: 'Network error', variant: 'destructive' });
    } finally {
      setSuspendLoading(false);
    }
  };

  const formatAmount = (n: number) =>
    new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(n);

  const formatTime = (iso: string | null | undefined) =>
    iso ? new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'short', timeStyle: 'medium' }).format(new Date(iso)) : '—';

  const statusBadge = (status: string) => {
    const colors: Record<string, string> = {
      active: 'bg-green-100 text-green-800',
      trial: 'bg-blue-100 text-blue-800',
      expired: 'bg-gray-100 text-gray-600',
      suspended: 'bg-red-100 text-red-800',
    };
    return (
      <Badge className={colors[status] ?? ''} variant="outline">
        {status}
      </Badge>
    );
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-gray-500">Loading...</div>
      </div>
    );
  }

  if (!merchant) {
    return (
      <div className="min-h-screen bg-gray-50 flex items-center justify-center">
        <div className="text-gray-500">Merchant not found</div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Header */}
      <header className="bg-black text-white border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
          <Link href="/merchants" className="flex items-center gap-2 text-sm text-white/80 hover:text-white">
            <ArrowLeft className="w-4 h-4" />Merchants
          </Link>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost" size="sm"
              onClick={fetchMerchant}
              className="text-white/80 hover:text-white hover:bg-white/10"
            >
              <RefreshCw className="w-4 h-4 mr-1" />Refresh
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
        {/* Merchant Info Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 bg-black/5 rounded-xl flex items-center justify-center">
              <Store className="w-7 h-7 text-gray-600" />
            </div>
            <div>
              <div className="flex items-center gap-3">
                <h1 className="text-2xl font-bold">{merchant.name || 'Unnamed'}</h1>
                {statusBadge(merchant.status)}
              </div>
              <p className="text-sm text-gray-500 mt-0.5">{merchant.email}</p>
            </div>
          </div>
          <div className="flex gap-2">
            <Dialog open={editOpen} onOpenChange={setEditOpen}>
              <DialogTrigger asChild>
                <Button variant="outline">Edit Merchant</Button>
              </DialogTrigger>
              <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                  <DialogTitle>Edit Merchant</DialogTitle>
                  <DialogDescription>Update merchant details, status, or reset password.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-2">
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="name">Business Name</Label>
                      <Input
                        id="name" value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="email">Email</Label>
                      <Input
                        id="email" type="email" value={editEmail}
                        onChange={(e) => setEditEmail(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-4">
                    <div className="space-y-2">
                      <Label htmlFor="status">Status</Label>
                      <Select value={editStatus} onValueChange={setEditStatus}>
                        <SelectTrigger><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="active">Active</SelectItem>
                          <SelectItem value="trial">Trial</SelectItem>
                          <SelectItem value="expired">Expired</SelectItem>
                          <SelectItem value="suspended">Suspended</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="trialEnd">Trial Ends</Label>
                      <Input
                        id="trialEnd" type="datetime-local"
                        value={editTrialEnd}
                        onChange={(e) => setEditTrialEnd(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="password">Reset Password (kosongkan jika tidak diubah)</Label>
                    <Input
                      id="password" type="text"
                      value={editPassword}
                      onChange={(e) => setEditPassword(e.target.value)}
                      placeholder="New password"
                    />
                  </div>
                </div>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setEditOpen(false)}>Cancel</Button>
                  <Button onClick={handleSave} disabled={saving}>
                    {saving ? 'Saving...' : 'Save Changes'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>

            <Dialog open={suspendOpen} onOpenChange={setSuspendOpen}>
              <DialogTrigger asChild>
                <Button variant="destructive" disabled={merchant.status === 'suspended'}>
                  {merchant.status === 'suspended' ? 'Suspended' : 'Suspend'}
                </Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>Suspend Merchant</DialogTitle>
                  <DialogDescription>
                    This will suspend <strong>{merchant.name || merchant.email}</strong>.
                    They will not be able to use the service until reactivated.
                  </DialogDescription>
                </DialogHeader>
                <DialogFooter>
                  <Button variant="outline" onClick={() => setSuspendOpen(false)}>Cancel</Button>
                  <Button variant="destructive" onClick={handleSuspend} disabled={suspendLoading}>
                    {suspendLoading ? 'Suspending...' : 'Confirm Suspend'}
                  </Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>
        </div>

        {/* Stats */}
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="text-xs uppercase tracking-wide">Total Transaksi</CardDescription>
              <CardTitle className="text-3xl">{merchant.stats.totalTransactions}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="text-xs uppercase tracking-wide">Total Revenue</CardDescription>
              <CardTitle className="text-2xl text-green-700">{formatAmount(merchant.stats.totalPaidAmount)}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="text-xs uppercase tracking-wide">Pending</CardDescription>
              <CardTitle className="text-3xl text-amber-600">{merchant.stats.pendingTransactions}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <CardDescription className="text-xs uppercase tracking-wide">API Keys</CardDescription>
              <CardTitle className="text-3xl">{merchant.stats.activeApiKeys}</CardTitle>
            </CardHeader>
          </Card>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Merchant Details */}
          <Card>
            <CardHeader>
              <CardTitle>Account Details</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex justify-between py-1.5 border-b">
                <span className="text-gray-500">ID</span>
                <span className="font-mono text-xs">{merchant.id}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b">
                <span className="text-gray-500">Status</span>
                <span>{statusBadge(merchant.status)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b">
                <span className="text-gray-500">Failed Attempts</span>
                <span className={merchant.failedAttempts > 0 ? 'text-red-600 font-medium' : ''}>
                  {merchant.failedAttempts}
                </span>
              </div>
              <div className="flex justify-between py-1.5 border-b">
                <span className="text-gray-500">Locked Until</span>
                <span>{merchant.lockedUntil ? formatTime(merchant.lockedUntil) : '—'}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b">
                <span className="text-gray-500">Email Verified</span>
                <span>{merchant.emailVerifiedAt ? formatTime(merchant.emailVerifiedAt) : 'No'}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b">
                <span className="text-gray-500">Last Login</span>
                <span>{formatTime(merchant.lastLoginAt)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b">
                <span className="text-gray-500">Trial Ends</span>
                <span>{formatTime(merchant.trialEndsAt)}</span>
              </div>
              <div className="flex justify-between py-1.5 border-b">
                <span className="text-gray-500">Registered</span>
                <span>{formatTime(merchant.createdAt)}</span>
              </div>
              <div className="flex justify-between py-1.5">
                <span className="text-gray-500">Updated</span>
                <span>{formatTime(merchant.updatedAt)}</span>
              </div>
            </CardContent>
          </Card>

          {/* Subscription Info */}
          <Card>
            <CardHeader>
              <CardTitle>Subscription</CardTitle>
            </CardHeader>
            <CardContent>
              {merchant.currentSubscription ? (
                <div className="space-y-3 text-sm">
                  <div className="flex justify-between py-1.5 border-b">
                    <span className="text-gray-500">Plan</span>
                    <span className="font-medium">{merchant.currentSubscription.planName}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b">
                    <span className="text-gray-500">Status</span>
                    <span>{statusBadge(merchant.currentSubscription.status)}</span>
                  </div>
                  <div className="flex justify-between py-1.5 border-b">
                    <span className="text-gray-500">Started</span>
                    <span>{formatTime(merchant.currentSubscription.startedAt)}</span>
                  </div>
                  <div className="flex justify-between py-1.5">
                    <span className="text-gray-500">Expires</span>
                    <span>{formatTime(merchant.currentSubscription.expiresAt)}</span>
                  </div>
                </div>
              ) : (
                <div className="text-sm text-gray-500 text-center py-6">
                  No active subscription
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Links */}
        <Card>
          <CardHeader>
            <CardTitle>Quick Links</CardTitle>
            <CardDescription>View merchant data in other sections</CardDescription>
          </CardHeader>
          <CardContent className="flex gap-4">
            <Button variant="outline" size="sm" asChild>
              <Link href={`/transactions?merchantId=${merchant.id}`}>
                <ExternalLink className="w-4 h-4 mr-1" />Transactions
              </Link>
            </Button>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
