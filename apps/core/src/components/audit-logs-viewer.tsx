'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowLeft, RefreshCw, Search, Shield, Activity, Key, LogOut, Settings, AlertTriangle, Download, FileSpreadsheet, Trash2 } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface AuditLog {
  id: string;
  adminUserId: string | null;
  adminUsername: string;
  action: string;
  targetType: string | null;
  targetId: string | null;
  details: Record<string, unknown> | null;
  ipAddress: string | null;
  userAgent: string | null;
  createdAt: string;
}

const ACTION_LABELS: Record<string, { label: string; color: string; icon: React.ElementType }> = {
  login_success: { label: 'Login Success', color: 'bg-green-100 text-green-800', icon: Activity },
  login_failed: { label: 'Login Failed', color: 'bg-red-100 text-red-800', icon: AlertTriangle },
  logout: { label: 'Logout', color: 'bg-gray-100 text-gray-700', icon: LogOut },
  create_transaction: { label: 'Create Transaction', color: 'bg-blue-100 text-blue-800', icon: Activity },
  resend_webhook: { label: 'Resend Webhook', color: 'bg-amber-100 text-amber-800', icon: Activity },
  create_api_key: { label: 'Create API Key', color: 'bg-purple-100 text-purple-800', icon: Key },
  revoke_api_key: { label: 'Revoke API Key', color: 'bg-red-100 text-red-800', icon: Key },
  update_settings: { label: 'Update Settings', color: 'bg-indigo-100 text-indigo-800', icon: Settings },
  session_locked: { label: 'Session Locked', color: 'bg-red-100 text-red-800', icon: AlertTriangle },
};

export function AuditLogsViewer() {
  const { toast } = useToast();
  const [logs, setLogs] = useState<AuditLog[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState<string>('all');
  const [targetTypeFilter, setTargetTypeFilter] = useState<string>('all');
  const [offset, setOffset] = useState(0);
  const [searchTargetId, setSearchTargetId] = useState('');
  const [retentionStats, setRetentionStats] = useState<{
    total: number;
    last7Days: number;
    last30Days: number;
    last90Days: number;
    olderThan90Days: number;
    retentionDays: number;
  } | null>(null);
  const [purging, setPurging] = useState(false);
  const limit = 50;

  const fetchLogs = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
      if (actionFilter !== 'all') params.set('action', actionFilter);
      if (targetTypeFilter !== 'all') params.set('targetType', targetTypeFilter);

      const res = await fetch(`/api/admin/audit-logs?${params}`);
      if (res.ok) {
        const data = await res.json();
        setLogs(data.data);
        setTotal(data.pagination.total);
      }
    } finally {
      setLoading(false);
    }
  }, [offset, actionFilter, targetTypeFilter]);

  const fetchRetentionStats = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/audit-logs/retention');
      if (res.ok) {
        const data = await res.json();
        setRetentionStats(data.data);
      }
    } catch (err) {
      console.error('Failed to fetch retention stats:', err);
    }
  }, []);

  useEffect(() => {
    fetchLogs();
    fetchRetentionStats();
  }, [fetchLogs, fetchRetentionStats]);

  const handleExportCsv = () => {
    const params = new URLSearchParams();
    if (actionFilter !== 'all') params.set('action', actionFilter);
    if (targetTypeFilter !== 'all') params.set('targetType', targetTypeFilter);
    window.open(`/api/admin/audit-logs/export?${params.toString()}`, '_blank');
  };

  const handleExportExcel = () => {
    const params = new URLSearchParams();
    if (actionFilter !== 'all') params.set('action', actionFilter);
    if (targetTypeFilter !== 'all') params.set('targetType', targetTypeFilter);
    window.open(`/api/admin/audit-logs/export-excel?${params.toString()}`, '_blank');
  };

  const handlePurge = async () => {
    if (!confirm(`Purge audit logs older than ${retentionStats?.retentionDays ?? 90} days? This cannot be undone.`)) {
      return;
    }
    setPurging(true);
    try {
      const res = await fetch('/api/admin/audit-logs/retention', { method: 'POST' });
      const data = await res.json();
      if (res.ok) {
        toast({
          title: 'Purge complete',
          description: `Deleted ${data.deleted} audit logs older than ${data.retentionDays} days.`,
        });
        fetchLogs();
        fetchRetentionStats();
      } else {
        toast({ title: 'Purge failed', description: data.message, variant: 'destructive' });
      }
    } finally {
      setPurging(false);
    }
  };

  const filteredLogs = searchTargetId
    ? logs.filter((l) => l.targetId?.toLowerCase().includes(searchTargetId.toLowerCase()))
    : logs;

  const formatTime = (iso: string) =>
    new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      dateStyle: 'short',
      timeStyle: 'medium',
    }).format(new Date(iso));

  const renderDetails = (details: Record<string, unknown> | null) => {
    if (!details) return null;
    const entries = Object.entries(details).slice(0, 5);
    return (
      <div className="text-xs space-y-0.5 mt-1">
        {entries.map(([k, v]) => (
          <div key={k} className="font-mono">
            <span className="text-gray-500">{k}:</span>{' '}
            <span className="text-gray-700">
              {typeof v === 'object' ? JSON.stringify(v) : String(v)}
            </span>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <header className="bg-black text-white border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-sm text-white/80 hover:text-white">
            <ArrowLeft className="w-4 h-4" />Dashboard
          </Link>
          <span className="text-xs text-white/60">Audit Logs</span>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Shield className="w-6 h-6" />Audit Logs
            </h1>
            <p className="text-sm text-gray-600 mt-1">
              {total} total events • Track all admin actions for security audit
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleExportCsv} disabled={loading || total === 0}>
              <Download className="w-4 h-4 mr-1" />
              CSV
            </Button>
            <Button variant="outline" size="sm" onClick={handleExportExcel} disabled={loading || total === 0}>
              <FileSpreadsheet className="w-4 h-4 mr-1" />
              Excel
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={handlePurge}
              disabled={purging || (retentionStats?.olderThan90Days ?? 0) === 0}
              className="text-red-600 hover:text-red-700 hover:bg-red-50"
            >
              <Trash2 className="w-4 h-4 mr-1" />
              {purging ? 'Purging...' : 'Purge Old'}
            </Button>
            <Button variant="ghost" size="sm" onClick={fetchLogs} disabled={loading}>
              <RefreshCw className={`w-4 h-4 mr-1 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        </div>

        {/* Retention Stats */}
        {retentionStats && (
          <Card>
            <CardContent className="p-4">
              <div className="grid grid-cols-2 md:grid-cols-5 gap-4 text-sm">
                <div>
                  <div className="text-xs text-gray-500 uppercase">Total</div>
                  <div className="font-semibold">{retentionStats.total}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 uppercase">Last 7 days</div>
                  <div className="font-semibold text-green-700">{retentionStats.last7Days}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 uppercase">Last 30 days</div>
                  <div className="font-semibold text-blue-700">{retentionStats.last30Days}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 uppercase">Last {retentionStats.retentionDays} days</div>
                  <div className="font-semibold text-purple-700">{retentionStats.last90Days}</div>
                </div>
                <div>
                  <div className="text-xs text-gray-500 uppercase">Older (will purge)</div>
                  <div className={`font-semibold ${retentionStats.olderThan90Days > 0 ? 'text-red-700' : 'text-gray-400'}`}>
                    {retentionStats.olderThan90Days}
                  </div>
                </div>
              </div>
              <div className="mt-3 text-xs text-gray-500">
                Auto-purge runs every minute via cron job. Logs older than {retentionStats.retentionDays} days are automatically deleted.
              </div>
            </CardContent>
          </Card>
        )}

        {/* Filters */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Filters</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="space-y-2">
                <label className="text-xs font-medium text-gray-700">Action</label>
                <Select value={actionFilter} onValueChange={(v) => { setActionFilter(v); setOffset(0); }}>
                  <SelectTrigger><SelectValue placeholder="All actions" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All actions</SelectItem>
                    <SelectItem value="login_success">Login Success</SelectItem>
                    <SelectItem value="login_failed">Login Failed</SelectItem>
                    <SelectItem value="logout">Logout</SelectItem>
                    <SelectItem value="create_transaction">Create Transaction</SelectItem>
                    <SelectItem value="resend_webhook">Resend Webhook</SelectItem>
                    <SelectItem value="create_api_key">Create API Key</SelectItem>
                    <SelectItem value="revoke_api_key">Revoke API Key</SelectItem>
                    <SelectItem value="update_settings">Update Settings</SelectItem>
                    <SelectItem value="session_locked">Session Locked</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-gray-700">Target Type</label>
                <Select value={targetTypeFilter} onValueChange={(v) => { setTargetTypeFilter(v); setOffset(0); }}>
                  <SelectTrigger><SelectValue placeholder="All targets" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">All targets</SelectItem>
                    <SelectItem value="admin_user">Admin User</SelectItem>
                    <SelectItem value="transaction">Transaction</SelectItem>
                    <SelectItem value="api_key">API Key</SelectItem>
                    <SelectItem value="session">Session</SelectItem>
                    <SelectItem value="setting">Setting</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <label className="text-xs font-medium text-gray-700">Search Target ID</label>
                <div className="relative">
                  <Search className="absolute left-2 top-2.5 h-4 w-4 text-gray-400" />
                  <Input
                    placeholder="01KWH3..."
                    value={searchTargetId}
                    onChange={(e) => setSearchTargetId(e.target.value)}
                    className="pl-8"
                  />
                </div>
              </div>
            </div>

            {(actionFilter !== 'all' || targetTypeFilter !== 'all' || searchTargetId) && (
              <div className="mt-4 flex items-center gap-2 flex-wrap">
                <span className="text-xs text-gray-500">Active filters:</span>
                {actionFilter !== 'all' && (
                  <Badge variant="secondary" className="text-xs">
                    Action: {ACTION_LABELS[actionFilter]?.label ?? actionFilter}
                  </Badge>
                )}
                {targetTypeFilter !== 'all' && (
                  <Badge variant="secondary" className="text-xs">
                    Target: {targetTypeFilter}
                  </Badge>
                )}
                {searchTargetId && (
                  <Badge variant="secondary" className="text-xs">
                    ID: {searchTargetId}*
                  </Badge>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 text-xs"
                  onClick={() => {
                    setActionFilter('all');
                    setTargetTypeFilter('all');
                    setSearchTargetId('');
                    setOffset(0);
                  }}
                >
                  Clear all
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Logs Table */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">
              Events ({filteredLogs.length} of {total})
            </CardTitle>
            <CardDescription>
              Showing {offset + 1}–{Math.min(offset + limit, total)} of {total} events
            </CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-center py-12 text-sm text-gray-500">Loading...</div>
            ) : filteredLogs.length === 0 ? (
              <div className="text-center py-12 text-sm text-gray-500">
                No audit logs match the current filters.
              </div>
            ) : (
              <div className="space-y-2">
                {filteredLogs.map((log) => {
                  const meta = ACTION_LABELS[log.action] ?? {
                    label: log.action,
                    color: 'bg-gray-100 text-gray-700',
                    icon: Activity,
                  };
                  const Icon = meta.icon;

                  return (
                    <div
                      key={log.id}
                      className="border rounded-lg p-3 hover:bg-gray-50 transition-colors"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3 flex-1 min-w-0">
                          <div className={`w-8 h-8 rounded ${meta.color} flex items-center justify-center flex-shrink-0`}>
                            <Icon className="w-4 h-4" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="font-medium text-sm">{meta.label}</span>
                              <Badge variant="outline" className="text-xs">
                                {log.adminUsername}
                              </Badge>
                              {log.targetType && (
                                <Badge variant="secondary" className="text-xs">
                                  {log.targetType}
                                </Badge>
                              )}
                              {log.targetId && (
                                <code className="text-xs font-mono text-gray-500 truncate max-w-xs">
                                  {log.targetId.slice(0, 24)}
                                  {log.targetId.length > 24 && '…'}
                                </code>
                              )}
                            </div>
                            {renderDetails(log.details)}
                            <div className="text-xs text-gray-400 mt-1">
                              {formatTime(log.createdAt)}
                              {log.ipAddress && ` • IP: ${log.ipAddress}`}
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Pagination */}
            {total > limit && (
              <div className="flex items-center justify-between mt-6 pt-4 border-t">
                <Button
                  variant="outline"
                  size="sm"
                  disabled={offset === 0}
                  onClick={() => setOffset(Math.max(0, offset - limit))}
                >
                  ← Previous
                </Button>
                <span className="text-sm text-gray-500">
                  Page {Math.floor(offset / limit) + 1} of {Math.ceil(total / limit)}
                </span>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={offset + limit >= total}
                  onClick={() => setOffset(offset + limit)}
                >
                  Next →
                </Button>
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
