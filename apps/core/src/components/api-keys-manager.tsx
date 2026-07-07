'use client';

import { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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
import { ArrowLeft, Copy, Key, Plus } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface ApiKey {
  id: string;
  label: string;
  keyPrefix: string;
  scopes: string[];
  createdAt: string;
  revokedAt: string | null;
  lastUsedAt: string | null;
}

export function ApiKeysManager() {
  const { toast } = useToast();
  const [keys, setKeys] = useState<ApiKey[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [label, setLabel] = useState('');
  const [creating, setCreating] = useState(false);
  const [newSecret, setNewSecret] = useState<string | null>(null);

  const fetchKeys = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/api-keys');
      if (res.ok) {
        const data = await res.json();
        setKeys(data.data);
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchKeys();
  }, [fetchKeys]);

  const handleCreate = async () => {
    setCreating(true);
    setNewSecret(null);
    try {
      const res = await fetch('/api/admin/api-keys', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label }),
      });
      const data = await res.json();
      if (res.ok) {
        setNewSecret(data.secret);
        toast({ title: 'API key created', description: 'Copy the secret — only shown once!' });
        fetchKeys();
      } else {
        toast({ title: 'Error', description: data.message, variant: 'destructive' });
      }
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (id: string) => {
    if (!confirm('Revoke this API key? This cannot be undone.')) return;
    const res = await fetch(`/api/admin/api-keys?id=${id}`, { method: 'DELETE' });
    if (res.ok) {
      toast({ title: 'API key revoked' });
      fetchKeys();
    }
  };

  const copyToClipboard = (text: string) => {
    navigator.clipboard.writeText(text);
    toast({ title: 'Copied to clipboard' });
  };

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <header className="bg-black text-white border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center justify-between">
          <Link href="/" className="flex items-center gap-2 text-sm text-white/80 hover:text-white">
            <ArrowLeft className="w-4 h-4" />
            Dashboard
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold flex items-center gap-2">
              <Key className="w-6 h-6" /> API Keys
            </h1>
            <p className="text-sm text-gray-600 mt-1">Manage API keys for REST API authentication</p>
          </div>
          <Dialog open={createOpen} onOpenChange={(v) => { setCreateOpen(v); if (!v) { setNewSecret(null); setLabel(''); } }}>
            <DialogTrigger asChild>
              <Button><Plus className="w-4 h-4 mr-2" />New Key</Button>
            </DialogTrigger>
            <DialogContent>
              <DialogHeader>
                <DialogTitle>Create API Key</DialogTitle>
                <DialogDescription>Generate a new API key. Copy the secret immediately — only shown once.</DialogDescription>
              </DialogHeader>
              {newSecret ? (
                <div className="space-y-3">
                  <div className="bg-amber-50 border border-amber-200 rounded p-3 text-sm text-amber-800">
                    <strong>Important:</strong> Copy this secret now. It will not be shown again.
                  </div>
                  <div className="bg-gray-900 text-green-400 p-3 rounded font-mono text-xs break-all">{newSecret}</div>
                  <Button className="w-full" onClick={() => copyToClipboard(newSecret)}>
                    <Copy className="w-4 h-4 mr-2" />Copy Secret
                  </Button>
                </div>
              ) : (
                <>
                  <div className="space-y-2 py-2">
                    <Label htmlFor="label">Label</Label>
                    <Input
                      id="label"
                      placeholder="e.g., Production Server"
                      value={label}
                      onChange={(e) => setLabel(e.target.value)}
                    />
                  </div>
                  <DialogFooter>
                    <Button onClick={handleCreate} disabled={creating || !label.trim()}>
                      {creating ? 'Creating...' : 'Create Key'}
                    </Button>
                  </DialogFooter>
                </>
              )}
            </DialogContent>
          </Dialog>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Keys</CardTitle>
            <CardDescription>{keys.length} API key{keys.length !== 1 ? 's' : ''} total</CardDescription>
          </CardHeader>
          <CardContent>
            {loading ? (
              <div className="text-center py-8 text-sm text-gray-500">Loading...</div>
            ) : keys.length === 0 ? (
              <div className="text-center py-8 text-sm text-gray-500">No API keys yet. Create one to get started.</div>
            ) : (
              <div className="space-y-2">
                {keys.map((k) => (
                  <div key={k.id} className="border rounded p-3 flex items-center justify-between">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium">{k.label}</span>
                        {k.revokedAt ? (
                          <Badge variant="secondary" className="bg-red-100 text-red-800">revoked</Badge>
                        ) : (
                          <Badge variant="outline" className="bg-green-100 text-green-800">active</Badge>
                        )}
                      </div>
                      <div className="text-xs text-gray-500 font-mono mt-1">{k.keyPrefix}…</div>
                      <div className="text-xs text-gray-400 mt-1">
                        Created {new Date(k.createdAt).toLocaleString('id-ID')}
                        {k.lastUsedAt && ` • Last used ${new Date(k.lastUsedAt).toLocaleString('id-ID')}`}
                      </div>
                    </div>
                    {!k.revokedAt && (
                      <Button variant="outline" size="sm" onClick={() => handleRevoke(k.id)}>Revoke</Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
