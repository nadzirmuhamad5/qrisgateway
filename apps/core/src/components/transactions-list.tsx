'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowLeft, RefreshCw, Search, Filter, X, Download, FileSpreadsheet } from 'lucide-react';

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

export function TransactionsList() {
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);

  // Filters
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [customerRef, setCustomerRef] = useState('');
  const [minAmount, setMinAmount] = useState('');
  const [maxAmount, setMaxAmount] = useState('');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [showAdvanced, setShowAdvanced] = useState(false);

  // Pagination
  const [offset, setOffset] = useState(0);
  const limit = 50;

  const fetch = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        limit: String(limit),
        offset: String(offset),
      });
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (search) params.set('search', search);
      if (customerRef) params.set('customerRef', customerRef);
      if (minAmount) params.set('minAmount', minAmount);
      if (maxAmount) params.set('maxAmount', maxAmount);
      if (startDate) params.set('startDate', startDate);
      if (endDate) params.set('endDate', endDate);

      const res = await fetch(`/api/admin/transactions?${params}`);
      if (res.ok) {
        const data = await res.json();
        setTransactions(data.data);
        setTotal(data.pagination.total);
      }
    } finally {
      setLoading(false);
    }
  }, [offset, statusFilter, search, customerRef, minAmount, maxAmount, startDate, endDate]);

  useEffect(() => {
    fetch();
  }, [fetch]);

  const formatAmount = (n: number) =>
    new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR', minimumFractionDigits: 0 }).format(n);

  const formatTime = (iso: string) =>
    new Intl.DateTimeFormat('id-ID', { timeZone: 'Asia/Jakarta', dateStyle: 'short', timeStyle: 'medium' }).format(new Date(iso));

  const clearFilters = () => {
    setStatusFilter('all');
    setSearch('');
    setCustomerRef('');
    setMinAmount('');
    setMaxAmount('');
    setStartDate('');
    setEndDate('');
    setOffset(0);
  };

  const handleExportCsv = () => {
    const params = new URLSearchParams();
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (search) params.set('search', search);
    if (customerRef) params.set('customerRef', customerRef);
    if (minAmount) params.set('minAmount', minAmount);
    if (maxAmount) params.set('maxAmount', maxAmount);
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);

    // Open in new tab — browser will trigger download
    window.open(`/api/admin/transactions/export?${params.toString()}`, '_blank');
  };

  const handleExportExcel = () => {
    const params = new URLSearchParams();
    if (statusFilter !== 'all') params.set('status', statusFilter);
    if (search) params.set('search', search);
    if (customerRef) params.set('customerRef', customerRef);
    if (minAmount) params.set('minAmount', minAmount);
    if (maxAmount) params.set('maxAmount', maxAmount);
    if (startDate) params.set('startDate', startDate);
    if (endDate) params.set('endDate', endDate);

    window.open(`/api/admin/transactions/export-excel?${params.toString()}`, '_blank');
  };

  const activeFilterCount = [
    statusFilter !== 'all',
    !!search,
    !!customerRef,
    !!minAmount,
    !!maxAmount,
    !!startDate,
    !!endDate,
  ].filter(Boolean).length;

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <header className="bg-black text-white border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-sm text-white/80 hover:text-white">
            <ArrowLeft className="w-4 h-4" />Dashboard
          </Link>
          <Button variant="ghost" size="sm" onClick={fetch} disabled={loading} className="text-white/80 hover:text-white hover:bg-white/10">
            <RefreshCw className={`w-4 h-4 mr-1 ${loading ? 'animate-spin' : ''}`} />Refresh
          </Button>
        </div>
      </header>

      <main className="flex-1 max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Transactions</h1>
            <p className="text-sm text-gray-600 mt-1">
              {total} transactions • Showing {offset + 1}–{Math.min(offset + limit, total)}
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
          </div>
        </div>

        {/* Search + Quick Filters */}
        <Card>
          <CardContent className="p-4 space-y-4">
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="absolute left-2 top-2.5 h-4 w-4 text-gray-400" />
                <Input
                  placeholder="Search by ID or customer ref..."
                  value={search}
                  onChange={(e) => { setSearch(e.target.value); setOffset(0); }}
                  className="pl-8"
                />
              </div>
              <Select value={statusFilter} onValueChange={(v) => { setStatusFilter(v); setOffset(0); }}>
                <SelectTrigger className="w-32"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All status</SelectItem>
                  <SelectItem value="pending">Pending</SelectItem>
                  <SelectItem value="paid">Paid</SelectItem>
                  <SelectItem value="expired">Expired</SelectItem>
                </SelectContent>
              </Select>
              <Button
                variant={showAdvanced ? 'default' : 'outline'}
                onClick={() => setShowAdvanced(!showAdvanced)}
              >
                <Filter className="w-4 h-4 mr-1" />
                Advanced
                {activeFilterCount > 0 && (
                  <Badge variant="secondary" className="ml-2 h-5 px-1.5 text-xs">
                    {activeFilterCount}
                  </Badge>
                )}
              </Button>
              {activeFilterCount > 0 && (
                <Button variant="ghost" onClick={clearFilters}>
                  <X className="w-4 h-4 mr-1" />Clear
                </Button>
              )}
            </div>

            {showAdvanced && (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t">
                <div className="space-y-1">
                  <Label className="text-xs">Customer Ref</Label>
                  <Input
                    placeholder="cust_001"
                    value={customerRef}
                    onChange={(e) => { setCustomerRef(e.target.value); setOffset(0); }}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Min Amount (Rp)</Label>
                  <Input
                    type="number"
                    placeholder="1000"
                    value={minAmount}
                    onChange={(e) => { setMinAmount(e.target.value); setOffset(0); }}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Max Amount (Rp)</Label>
                  <Input
                    type="number"
                    placeholder="10000000"
                    value={maxAmount}
                    onChange={(e) => { setMaxAmount(e.target.value); setOffset(0); }}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Start Date</Label>
                  <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => { setStartDate(e.target.value); setOffset(0); }}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">End Date</Label>
                  <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => { setEndDate(e.target.value); setOffset(0); }}
                  />
                </div>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Table */}
        <Card>
          <CardContent className="p-0">
            {loading ? (
              <div className="text-center py-12 text-sm text-gray-500">Loading...</div>
            ) : transactions.length === 0 ? (
              <div className="text-center py-12 text-sm text-gray-500">
                No transactions match the current filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="bg-gray-50 border-y text-xs uppercase tracking-wide text-gray-500">
                    <tr className="text-left">
                      <th className="px-3 py-2 font-medium">ID</th>
                      <th className="px-3 py-2 font-medium">Amount</th>
                      <th className="px-3 py-2 font-medium">Unique</th>
                      <th className="px-3 py-2 font-medium">Total</th>
                      <th className="px-3 py-2 font-medium">Mode</th>
                      <th className="px-3 py-2 font-medium">Status</th>
                      <th className="px-3 py-2 font-medium">Customer Ref</th>
                      <th className="px-3 py-2 font-medium">API Key</th>
                      <th className="px-3 py-2 font-medium">Created</th>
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
                          <Badge variant={t.mode === 'server' ? 'default' : 'secondary'} className="text-xs">{t.mode}</Badge>
                        </td>
                        <td className="px-3 py-2">
                          <Badge
                            variant="outline"
                            className={
                              t.status === 'paid'
                                ? 'bg-green-100 text-green-800'
                                : t.status === 'expired'
                                ? 'bg-gray-100 text-gray-600'
                                : 'bg-amber-100 text-amber-800'
                            }
                          >
                            {t.status}
                          </Badge>
                        </td>
                        <td className="px-3 py-2 text-gray-600 font-mono text-xs">{t.customerRef ?? '—'}</td>
                        <td className="px-3 py-2 text-xs text-gray-600">{t.apiKeyLabel}</td>
                        <td className="px-3 py-2 text-gray-500 text-xs">{formatTime(t.createdAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {/* Pagination */}
            {total > limit && (
              <div className="flex items-center justify-between p-4 border-t">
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
