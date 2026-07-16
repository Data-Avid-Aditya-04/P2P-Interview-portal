import { Pool } from "pg";

// A single shared connection pool for the whole server process.
// Next.js can hot-reload server modules in dev, which would otherwise create
// a fresh Pool (and fresh TCP connections) on every reload — stash it on
// globalThis so dev mode reuses the same pool, same as the standard
// Prisma-singleton pattern documented for Next.js.
declare global {
  // eslint-disable-next-line no-var
  var __pgPool: Pool | undefined;
}

function createPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error(
      "DATABASE_URL is not set. Add it to your environment (see .env.example)."
    );
  }
  return new Pool({
    connectionString,
    // Most managed Postgres providers (Neon, Supabase, Railway, RDS) require
    // SSL. Vercel Postgres injects DATABASE_URL with sslmode already set, and
    // Neon/Supabase URLs typically include ?sslmode=require, so this is a
    // permissive default rather than a hardcoded requirement.
    ssl:
      process.env.NODE_ENV === "production"
        ? { rejectUnauthorized: false }
        : undefined,
  });
}

export const pool = globalThis.__pgPool ?? createPool();

if (process.env.NODE_ENV !== "production") {
  globalThis.__pgPool = pool;
}
