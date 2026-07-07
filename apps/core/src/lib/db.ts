/**
 * Drizzle ORM helpers — re-export db and drizzle operators.
 * Schema tables are imported directly from '@/db/schema' in each file.
 */

export { db, type Database } from '../../db/index';
export * as schema from '../../db/schema';
export {
  eq,
  and,
  or,
  gt,
  lt,
  gte,
  lte,
  ne,
  isNull,
  isNotNull,
  desc,
  asc,
  count,
  like,
  sql,
} from 'drizzle-orm';
