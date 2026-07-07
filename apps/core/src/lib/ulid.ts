/**
 * ULID generator — sortable, URL-safe, 26 chars.
 */

import { monotonicFactory } from 'ulid';

const factory = monotonicFactory();

export function generateUlid(): string {
  return factory();
}
