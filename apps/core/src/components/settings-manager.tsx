'use client';

import { useState, useEffect } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ArrowLeft, Save } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';

interface Settings {
  poll_interval_ms: string;
  webhook_url: string;
  webhook_secret: string;
  webhook_max_attempts: string;
  static_qris: string;
  amount_tolerance: string;
  timezone: string;
  default_expires_sec: string;
  sse_heartbeat_sec: string;
  rate_limit_per_min: string;
}

export function SettingsManager() {
  const { toast } = useToast();
  const [settings, setSettings] = useState<Settings | null>(null);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/admin/settings')
      .then((r) => r.json())
      .then((d) => setSettings(d.data))
      .finally(() => setLoading(false));
  }, []);

  const handleSave = async () => {
    if (!settings) return;
    setSaving(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(settings),
      });
      const data = await res.json();
      if (res.ok) {
        setSettings(data.data);
        toast({ title: 'Settings saved' });
      } else {
        toast({ title: 'Error', description: data.message, variant: 'destructive' });
      }
    } finally {
      setSaving(false);
    }
  };

  if (loading || !settings) {
    return <div className="min-h-screen flex items-center justify-center text-gray-500">Loading...</div>;
  }

  return (
    <div className="min-h-screen flex flex-col bg-gray-50">
      <header className="bg-black text-white border-b">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 flex items-center">
          <Link href="/" className="flex items-center gap-2 text-sm text-white/80 hover:text-white">
            <ArrowLeft className="w-4 h-4" />Dashboard
          </Link>
        </div>
      </header>

      <main className="flex-1 max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8 w-full space-y-6">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold">Settings</h1>
            <p className="text-sm text-gray-600 mt-1">Runtime configuration — changes apply without restart</p>
          </div>
          <Button onClick={handleSave} disabled={saving}>
            <Save className="w-4 h-4 mr-2" />
            {saving ? 'Saving...' : 'Save Changes'}
          </Button>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Poller</CardTitle>
            <CardDescription>GoPay mutation polling configuration</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="poll_interval_ms">Poll Interval (ms)</Label>
              <Input
                id="poll_interval_ms"
                type="number"
                value={settings.poll_interval_ms}
                onChange={(e) => setSettings({ ...settings, poll_interval_ms: e.target.value })}
              />
              <p className="text-xs text-gray-500">Vercel Cron minimum: 60000 (1 minute)</p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="amount_tolerance">Amount Tolerance (Rp)</Label>
              <Input
                id="amount_tolerance"
                type="number"
                value={settings.amount_tolerance}
                onChange={(e) => setSettings({ ...settings, amount_tolerance: e.target.value })}
              />
              <p className="text-xs text-gray-500">Tolerance for matching mutations to transactions</p>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Webhook</CardTitle>
            <CardDescription>Outbound webhook delivery configuration</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="webhook_url">Webhook URL</Label>
              <Input
                id="webhook_url"
                placeholder="https://your-app.com/webhook/qris"
                value={settings.webhook_url}
                onChange={(e) => setSettings({ ...settings, webhook_url: e.target.value })}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="webhook_secret">Webhook Secret (HMAC-SHA256)</Label>
              <Input
                id="webhook_secret"
                type="password"
                value={settings.webhook_secret}
                onChange={(e) => setSettings({ ...settings, webhook_secret: e.target.value })}
              />
              <p className="text-xs text-gray-500">Used for X-Signature header. Client must verify.</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="webhook_max_attempts">Max Attempts</Label>
                <Input
                  id="webhook_max_attempts"
                  type="number"
                  value={settings.webhook_max_attempts}
                  onChange={(e) => setSettings({ ...settings, webhook_max_attempts: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Retry Schedule</Label>
                <div className="text-xs text-gray-600 p-2 bg-gray-50 rounded border font-mono">
                  1s → 4s → 16s → 64s → 60s (capped)
                </div>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>QRIS</CardTitle>
            <CardDescription>Static QRIS template from GoPay Merchant dashboard</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="static_qris">Static QRIS Template</Label>
              <Textarea
                id="static_qris"
                rows={4}
                className="font-mono text-xs"
                placeholder="00020101021226670016ID.CO.QRIS.WWW..."
                value={settings.static_qris}
                onChange={(e) => setSettings({ ...settings, static_qris: e.target.value })}
              />
              <p className="text-xs text-gray-500">Base QRIS string from GoPay. System injects amount + CRC.</p>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="default_expires_sec">Default Expires (sec)</Label>
                <Input
                  id="default_expires_sec"
                  type="number"
                  value={settings.default_expires_sec}
                  onChange={(e) => setSettings({ ...settings, default_expires_sec: e.target.value })}
                />
              </div>
              <div className="space-y-2">
                <Label>Timezone</Label>
                <Select
                  value={settings.timezone}
                  onValueChange={(v) => setSettings({ ...settings, timezone: v })}
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Asia/Jakarta">WIB (UTC+7)</SelectItem>
                    <SelectItem value="Asia/Makassar">WITA (UTC+8)</SelectItem>
                    <SelectItem value="Asia/Jayapura">WIT (UTC+9)</SelectItem>
                    <SelectItem value="UTC">UTC</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Rate Limiting</CardTitle>
            <CardDescription>API rate limit per minute per API key</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-2">
              <Label htmlFor="rate_limit_per_min">Requests per Minute</Label>
              <Input
                id="rate_limit_per_min"
                type="number"
                value={settings.rate_limit_per_min}
                onChange={(e) => setSettings({ ...settings, rate_limit_per_min: e.target.value })}
              />
            </div>
          </CardContent>
        </Card>
      </main>
    </div>
  );
}
