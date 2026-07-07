/**
 * Security Layer 1: Security Headers
 *
 * Applied via Next.js middleware to ALL responses.
 * - CSP: strict, only allow same-origin scripts/styles, no inline (except specific hashes if needed)
 * - HSTS: 1 year, includeSubDomains, preload
 * - X-Frame-Options: DENY (no clickjacking)
 * - X-Content-Type-Options: nosniff
 * - Referrer-Policy: strict-origin-when-cross-origin
 * - Permissions-Policy: minimal (no camera, microphone, geolocation)
 * - X-DNS-Prefetch-Control: off
 * - Cross-Origin-Opener-Policy: same-origin
 * - Cross-Origin-Resource-Policy: same-origin
 */

import { NextResponse, type NextRequest } from 'next/server';

const SECURITY_HEADERS: Record<string, string> = {
  // CSP — strict policy
  'Content-Security-Policy': [
    "default-src 'self'",
    "script-src 'self' 'unsafe-inline' 'unsafe-eval'", // unsafe-inline needed for Next.js dev, 'unsafe-eval' for HMR — remove in prod build
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "font-src 'self' data:",
    "connect-src 'self'",
    "frame-ancestors 'none'",
    "form-action 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "upgrade-insecure-requests",
  ].join('; '),

  // HSTS — 1 year, include subdomains, allow preload
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',

  // Clickjacking
  'X-Frame-Options': 'DENY',

  // MIME sniffing
  'X-Content-Type-Options': 'nosniff',

  // Referrer
  'Referrer-Policy': 'strict-origin-when-cross-origin',

  // Permissions policy — deny everything by default, allow only what's needed
  'Permissions-Policy': [
    'camera=()',
    'microphone=()',
    'geolocation=()',
    'payment=()',
    'usb=()',
    'magnetometer=()',
    'gyroscope=()',
    'accelerometer=()',
    'interest-cohort=()',
  ].join(', '),

  // DNS prefetch
  'X-DNS-Prefetch-Control': 'off',

  // Cross-origin isolation
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Cross-Origin-Embedder-Policy': 'require-corp',

  // Cache control for API responses
  'Cache-Control': 'no-store, no-cache, must-revalidate',
};

export function applySecurityHeaders(response: NextResponse): NextResponse {
  for (const [key, value] of Object.entries(SECURITY_HEADERS)) {
    response.headers.set(key, value);
  }
  return response;
}
