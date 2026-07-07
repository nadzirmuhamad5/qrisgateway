/** @type {import('drizzle-kit').Config} */
module.exports = {
  schema: './db/schema.ts',
  out: './drizzle',
  dialect: 'sqlite',
  dbCredentials: {
    url: 'file:./db/qris.db',
  },
  verbose: true,
  strict: true,
};
