/**
 * Seed subscription plans and trial settings.
 * Run: node src/scripts/seed-plans.cjs
 */

const Database = require('better-sqlite3');
const path = require('path');
const crypto = require('crypto');

const DB_PATH = path.join(__dirname, '..', '..', 'db', 'qris.db');

function generateUlid() {
  const timestamp = Date.now().toString(36).toUpperCase().padStart(10, '0');
  const random = crypto.randomBytes(8).toString('hex').toUpperCase();
  return timestamp + random;
}

function main() {
  const db = new Database(DB_PATH);
  db.pragma('foreign_keys = ON');

  const plans = [
    { name: '1 Bulan', price: 99000, durationDays: 30 },
    { name: '3 Bulan', price: 250000, durationDays: 90 },
    { name: '6 Bulan', price: 550000, durationDays: 180 },
    { name: '12 Bulan', price: 999000, durationDays: 360 },
  ];

  for (const plan of plans) {
    const existing = db.prepare('SELECT id FROM subscription_plans WHERE name = ?').get(plan.name);
    if (existing) {
      console.log(`Plan "${plan.name}" already exists, skipping`);
      continue;
    }
    db.prepare(
      'INSERT INTO subscription_plans (id, name, price, duration_days, is_active) VALUES (?, ?, ?, ?, 1)'
    ).run(generateUlid(), plan.name, plan.price, plan.durationDays);
    console.log(`Created plan: ${plan.name} - Rp ${plan.price.toLocaleString('id-ID')}`);
  }

  // Seed trial settings
  const trialSettings = [
    { key: 'merchant_trial_max_amount', value: '1000000', type: 'number', desc: 'Max amount per transaction during trial' },
    { key: 'merchant_trial_max_transactions', value: '10', type: 'number', desc: 'Max total transactions during trial' },
    { key: 'merchant_trial_duration_hours', value: '24', type: 'number', desc: 'Trial duration in hours' },
  ];

  for (const s of trialSettings) {
    const existing = db.prepare('SELECT key FROM settings WHERE key = ?').get(s.key);
    if (!existing) {
      db.prepare(
        'INSERT INTO settings (key, value, value_type, description) VALUES (?, ?, ?, ?)'
      ).run(s.key, s.value, s.type, s.desc);
      console.log(`Created setting: ${s.key} = ${s.value}`);
    }
  }

  db.close();
  console.log('Seed complete.');
}

main();
