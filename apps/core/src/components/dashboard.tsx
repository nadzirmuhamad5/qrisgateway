'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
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
import { Textarea } from '@/components/ui/textarea';
import { useToast } from '@/hooks/use-toast';
import { LogoutButton } from './logout-button';
import {
  Activity,
  CheckCircle2,
  Clock,
  DollarSign,
  TrendingUp,
  RefreshCw,
  Plus,
  ExternalLink,
  Copy,
  QrCode,
  Wifi,
  WifiOff,
} from 'lucide-react';

interface DashboardUser {
  id: string;
  username: string;
  adminUserId: string;
}

interface Stats {
  pending: number;
  paid24h: number;
  expired24h: number;
  volume24h: number;
}

interface Transaction {
  id: string;
  amountBase: number;
  uniqueCode: number | null;
  amountTotal: number;
  mode: string;
  status: string;
  customerRef: string | null;
  createdAt: string;
  expiresAt: string;
  paidAt: string | null;
  apiKeyLabel: string;
}

export function Dashboard({ user }: { user: DashboardUser }) {
  const router = useRouter();
  const { toast } = useToast();
  const [stats, setStats] = useState<Stats>({ pending: 0, paid24h: 0, expired24h: 0, volume24h: 0 });
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState({
    amount: 50000,
    mode: 'server' as 'server' | 'client',
    customerRef: 'DEMO-001',
    metadata: '{"product":"Premium Subscription"}',
  });
  const [createdTx, setCreatedTx] = useState<any>(null);
  const [creating, setCreating] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);
  const [lastUpdate, setLastUpdate] = useState<Date | null>(null);
  const eventSourceRef = useRef<EventSource | null>(null);

  const fetchStats = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/dashboard-stats');
      if (res.ok) {
        const data = await res.json();
        setStats(data);
      }
    } catch (err) {
      console.error('Failed to fetch stats:', err);
    }
  }, []);

  const fetchTransactions = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/transactions?limit=20');
      if (res.ok) {
        const data = await res.json();
        setTransactions(data.data);
      }
    } catch (err) {
      console.error('Failed to fetch transactions:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
    fetchTransactions();
    const interval = setInterval(() => {
      fetchStats();
      fetchTransactions();
    }, 5000);
    return () => clearInterval(interval);
  }, [fetchStats, fetchTransactions]);

  // SSE connection for real-time updates
  useEffect(() => {
    if (typeof window === 'undefined') return;

    let reconnectTimer: ReturnType<typeof setTimeout> | null = null;

    const connect = () => {
      try {
        const es = new EventSource('/api/admin/sse');
        eventSourceRef.current = es;

        es.addEventListener('connected', () => {
          setSseConnected(true);
        });

        es.addEventListener('stats', (e) => {
          try {
            const data = JSON.parse(e.data);
            setStats((prev) => ({
              ...prev,
              pending: data.pending ?? prev.pending,
              paid24h: data.paid24h ?? prev.paid24h,
              expired24h: data.expired24h ?? prev.expired24h,
            }));
            setLastUpdate(new Date());
          } catch {}
        });

        es.addEventListener('heartbeat', () => {
          setLastUpdate(new Date());
        });

        es.addEventListener('close', (e) => {
          setSseConnected(false);
          es.close();
          // Auto-reconnect after 3 seconds (Vercel closes after 25s)
          try {
            const data = JSON.parse((e as MessageEvent).data);
            if (data.retry) {
              reconnectTimer = setTimeout(connect, 3000);
            }
          } catch {}
        });

        es.onerror = () => {
          setSseConnected(false);
          es.close();
          reconnectTimer = setTimeout(connect, 5000);
        };
      } catch (err) {
        console.error('SSE connection failed:', err);
        reconnectTimer = setTimeout(connect, 5000);
      }
    };

    connect();

    return () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (eventSourceRef.current) {
        eventSourceRef.current.close();
      }
    };
  }, []);

  const formatAmount = (n: number) =>
    new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(n);

  const formatTime = (iso: string) =>
    new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      dateStyle: 'short',
      timeStyle: 'medium',
    }).format(new Date(iso));

  const handleCreate = async () => {
    setCreating(true);
    setCreatedTx(null);
    try {
      let metadata = undefined;
      try {
        metadata = JSON.parse(createForm.metadata);
      } catch {}

      const res = await fetch('/api/admin/transactions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amount: createForm.amount,
          mode: createForm.mode,
          customerRef: createForm.customerRef || undefined,
          metadata,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        toast({ title: 'Error', description: data.message || 'Failed to create', variant: 'destructive' });
        return;
      }

      setCreatedTx(data);
      toast({ title: 'Transaction created', description: `ID: ${data.id.slice(0, 16)}...` });
      fetchStats();
      fetchTransactions();
    } catch (err) {
      toast({ title: 'Error', description: 'Network error', variant: 'destructive' });
    } finally {
      setCreating(false);
    }
  };

  const handleResend = async (txId: string, event: 'paid' | 'expired') => {
    try {
      const res = await fetch('/api/admin/webhook/resend', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ transactionId: txId, event }),
      });
      const data = await res.json();
      if (data.ok) {
        toast({ title: 'Webhook resent', description: `Attempt #${data.attempt} succeeded` });
      } else {
        toast({
          title: 'Webhook failed',
          description: `Status: ${data.statusCode}`,
          variant: 'destructive',
        });
      }
    } catch {
      toast({ title: 'Error', description: 'Failed to resend', variant: 'destructive' });
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      {/* Top Nav */}
      <header className="bg-black text-white border-b sticky top-0 z-10">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
          <div className="flex items-center gap-8">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 bg-white/10 rounded flex items-center justify-center font-bold text-sm">Q</div>
              <span className="font-semibold">QRIS Gateway</span>
            </div>
            <nav className="hidden md:flex items-center gap-6 text-sm">
              <Link href="/" className="text-white">Dashboard</Link>
              <Link href="/transactions" className="text-white/70 hover:text-white">Transactions</Link>
              <Link href="/api-keys" className="text-white/70 hover:text-white">API Keys</Link>
              <Link href="/merchants" className="text-white/70 hover:text-white">Merchants</Link>
              <Link href="/audit-logs" className="text-white/70 hover:text-white">Audit Logs</Link>
              <Link href="/settings" className="text-white/70 hover:text-white">Settings</Link>
            </nav>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <Badge variant="outline" className="border-white/30 text-white">
              {user.username}
            </Badge>
            <LogoutButton />
          </div>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
            <p className="text-sm text-gray-600 mt-1">Self-hosted QRIS payment gateway via GoPay Merchant</p>
          </div>
          <div className="flex items-center gap-3">
            {/* SSE Real-time indicator */}
            <div className="flex items-center gap-2 px-3 py-1.5 rounded-full bg-gray-100 border">
              {sseConnected ? (
                <>
                  <Wifi className="w-3.5 h-3.5 text-green-600" />
                  <span className="text-xs font-medium text-green-700">Live</span>
                </>
              ) : (
                <>
                  <WifiOff className="w-3.5 h-3.5 text-gray-400" />
                  <span className="text-xs font-medium text-gray-500">Offline</span>
                </>
              )}
              {lastUpdate && (
                <span className="text-xs text-gray-400">
                  • {lastUpdate.toLocaleTimeString('id-ID')}
                </span>
              )}
            </div>
            <Dialog open={createOpen} onOpenChange={(v) => { setCreateOpen(v); if (!v) setCreatedTx(null); }}>
              <DialogTrigger asChild>
                <Button><Plus className="w-4 h-4 mr-2" />New Transaction</Button>
              </DialogTrigger>
            <DialogContent className="sm:max-w-[600px]">
              <DialogHeader>
                <DialogTitle>Create Transaction</DialogTitle>
                <DialogDescription>Generate QRIS dynamic for testing or admin purposes.</DialogDescription>
              </DialogHeader>
              {createdTx ? (
                <div className="space-y-3">
                  <div className="bg-green-50 border border-green-200 rounded p-3 text-sm">
                    <div className="font-medium text-green-900">Transaction created successfully</div>
                    <div className="text-xs text-green-700 mt-1">ID: <code className="font-mono">{createdTx.id}</code></div>
                    <div className="text-xs text-green-700">Total: {formatAmount(createdTx.amountTotal)} (unique code: {createdTx.uniqueCode ?? 'null'})</div>
                  </div>
                  <div className="bg-white border rounded p-4 flex flex-col items-center">
                    <img src={createdTx.qrisPngUrl} alt="QRIS" className="w-64 h-64 border" />
                    <div className="text-xs font-mono text-gray-600 mt-2 break-all max-w-full">{createdTx.qrisString}</div>
                  </div>
                  <div className="flex gap-2">
                    <Button variant="outline" className="flex-1" onClick={() => { setCreatedTx(null); }}>
                      Create Another
                    </Button>
                    <Button variant="outline" className="flex-1" asChild>
                      <a href={`${createdTx.qrisPngUrl}`} target="_blank" rel="noopener noreferrer">
                        <ExternalLink className="w-4 h-4 mr-2" />Open PNG
                      </a>
                    </Button>
                  </div>
                </div>
              ) : (
                <>
                  <div className="space-y-4 py-2">
                    <div className="grid grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <Label htmlFor="amount">Amount (Rp)</Label>
                        <Input
                          id="amount"
                          type="number"
                          value={createForm.amount}
                          onChange={(e) => setCreateForm({ ...createForm, amount: parseInt(e.target.value, 10) || 0 })}
                          min={1000}
                          max={10000000}
                        />
                      </div>
                      <div className="space-y-2">
                        <Label htmlFor="mode">Mode</Label>
                        <Select
                          value={createForm.mode}
                          onValueChange={(v: 'server' | 'client') => setCreateForm({ ...createForm, mode: v })}
                        >
                          <SelectTrigger><SelectValue /></SelectTrigger>
                          <SelectContent>
                            <SelectItem value="server">server (auto unique code 0-999)</SelectItem>
                            <SelectItem value="client">client (nominal apa adanya)</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="customerRef">Customer Ref (optional)</Label>
                      <Input
                        id="customerRef"
                        value={createForm.customerRef}
                        onChange={(e) => setCreateForm({ ...createForm, customerRef: e.target.value })}
                        pattern="[a-zA-Z0-9_-]+"
                        maxLength={64}
                      />
                    </div>
                    <div className="space-y-2">
                      <Label htmlFor="metadata">Metadata (JSON, optional)</Label>
                      <Textarea
                        id="metadata"
                        rows={2}
                        value={createForm.metadata}
                        onChange={(e) => setCreateForm({ ...createForm, metadata: e.target.value })}
                        className="font-mono text-xs"
                      />
                    </div>
                  </div>
                  <DialogFooter>
                    <Button onClick={handleCreate} disabled={creating}>
                      {creating ? 'Creating...' : 'Create Transaction'}
                    </Button>
                  </DialogFooter>
                </>
              )}
            </DialogContent>
          </Dialog>
          </div>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardDescription className="text-xs uppercase tracking-wide">Pending</CardDescription>
                <Clock className="w-4 h-4 text-amber-600" />
              </div>
              <CardTitle className="text-3xl text-amber-700">{stats.pending}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardDescription className="text-xs uppercase tracking-wide">Paid (24h)</CardDescription>
                <CheckCircle2 className="w-4 h-4 text-green-600" />
              </div>
              <CardTitle className="text-3xl text-green-700">{stats.paid24h}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardDescription className="text-xs uppercase tracking-wide">Expired (24h)</CardDescription>
                <Activity className="w-4 h-4 text-gray-500" />
              </div>
              <CardTitle className="text-3xl text-gray-700">{stats.expired24h}</CardTitle>
            </CardHeader>
          </Card>
          <Card>
            <CardHeader className="pb-2">
              <div className="flex items-center justify-between">
                <CardDescription className="text-xs uppercase tracking-wide">Volume (24h)</CardDescription>
                <TrendingUp className="w-4 h-4 text-purple-600" />
              </div>
              <CardTitle className="text-2xl text-purple-700">{formatAmount(stats.volume24h)}</CardTitle>
            </CardHeader>
          </Card>
        </div>

        {/* Recent Transactions */}
        <Card>
          <CardHeader className="flex-row items-center justify-between space-y-0">
            <div>
              <CardTitle>Recent Transactions</CardTitle>
              <CardDescription>Last 20 transactions across all statuses</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => { fetchStats(); fetchTransactions(); }}>
              <RefreshCw className="w-4 h-4 mr-1" />Refresh
            </Button>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-center py-12 text-sm text-gray-500">Loading...</div>
            ) : transactions.length === 0 ? (
              <div className="text-center py-12 text-sm text-gray-500">
                No transactions yet. Click "New Transaction" to create one.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-y">
                    <tr className="text-left text-xs uppercase tracking-wide text-gray-500">
                      <th className="px-3 py-2 font-medium">ID</th>
                      <th className="px-3 py-2 font-medium">Amount</th>
                      <th className="px-3 py-2 font-medium">Unique</th>
                      <th className="px-3 py-2 font-medium">Total</th>
                      <th className="px-3 py-2 font-medium">Mode</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 font-medium">Customer Ref</th>
                      <th className="px-3 py-2 font-medium">Created</th>
                      <th className="px-3 py-2 font-medium">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y">
                    {transactions.map((t) => (
                      <tr key={t.id} className="hover:bg-gray-50">
                        <td className="px-3 py-2 font-mono text-xs">
                          <Link href={`/transactions/${t.id}`} className="text-blue-600 hover:underline">
                            {t.id.slice(0, 16)}…
                          </Link>
                        </td>
                        <td className="px-3 py-2">{formatAmount(t.amountBase)}</td>
                        <td className="px-3 py-2 text-gray-500">{t.uniqueCode ?? '—'}</td>
                        <td className="px-3 py-2 font-medium">{formatAmount(t.amountTotal)}</td>
                        <td className="px-3 py-2">
                          <Badge variant={t.mode === 'server' ? 'default' : 'secondary'} className="text-xs">
                            {t.mode}
                          </Badge>
                        </td>
                        <td className="px-3 py-2">
                          <Badge
                            variant={t.status === 'paid' ? 'default' : t.status === 'expired' ? 'secondary' : 'outline'}
                            className={
                              t.status === 'paid'
                                ? 'bg-green-100 text-green-800 hover:bg-green-100'
                                : t.status === 'expired'
                                ? 'bg-gray-100 text-gray-600 hover:bg-gray-100'
                                : 'bg-amber-100 text-amber-800 hover:bg-amber-100'
                            }
                          >
                            {t.status}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-gray-600">{t.customerRef ?? '—'}</td>
                        <td className="px-3 py-2 text-gray-500 text-xs">{formatTime(t.createdAt)}</td>
                        <td className="px-3 py-2">
                          <div className="flex gap-1">
                            <Link href={`/transactions/${t.id}`}>
                              <Button variant="ghost" size="sm" className="h-7 px-2 text-xs">View</Button>
                            </Link>
                            {(t.status === 'paid' || t.status === 'expired') && (
                              <Button
                                variant="ghost"
                                size="sm"
                                className="h-7 px-2 text-xs"
                                onClick={() => handleResend(t.id, t.status as 'paid' | 'expired')}
                              >
                                Resend
                              </Button>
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

        {/* API Quick Reference */}
        <Card>
          <CardHeader>
            <CardTitle>API Quick Reference</CardTitle>
            <CardDescription>REST API endpoints — auth via <code className="font-mono bg-gray-100 px-1 rounded">X-API-Key</code> header</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex items-center gap-3">
              <Badge className="bg-green-100 text-green-800 hover:bg-green-100 w-16 justify-center">POST</Badge>
              <code className="font-mono text-gray-800 flex-1">/api/payment</code>
              <span className="text-gray-500 text-xs">Create transaction + QRIS</span>
            </div>
            <div className="flex items-center gap-3">
              <Badge variant="secondary" className="w-16 justify-center">GET</Badge>
              <code className="font-mono text-gray-800 flex-1">/api/payment/[id]</code>
              <span className="text-gray-500 text-xs">Transaction detail</span>
            </div>
            <div className="flex items-center gap-3">
              <Badge variant="secondary" className="w-16 justify-center">GET</Badge>
              <code className="font-mono text-gray-800 flex-1">/api/payment/[id]/qris.png</code>
              <span className="text-gray-500 text-xs">QRIS PNG download</span>
            </div>
            <div className="flex items-center gap-3">
              <Badge variant="secondary" className="w-16 justify-center">GET</Badge>
              <code className="font-mono text-gray-800 flex-1">/api/payments?limit=50</code>
              <span className="text-gray-500 text-xs">List pending</span>
            </div>
            <div className="flex items-center gap-3">
              <Badge variant="secondary" className="w-16 justify-center">GET</Badge>
              <code className="font-mono text-gray-800 flex-1">/api/health</code>
              <span className="text-gray-500 text-xs">Health check (no auth)</span>
            </div>
          </CardContent>
        </Card>
      </main>

      <footer className="border-t bg-white mt-auto">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 text-xs text-gray-500 flex items-center justify-between">
          <span>QRIS Gateway v1.0.0 — Next.js + Supabase ready</span>
          <span className="font-mono">cron poll: 1 min</span>
        </div>
      </footer>
    </div>
  );
}
