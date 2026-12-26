// Postgres on Vercel (Neon). DATABASE_URL is added to the project when the database is connected.
import pg from 'pg';

let pool, ready;
export const configured = () => !!(process.env.DATABASE_URL || process.env.POSTGRES_URL);
function getPool() {
  if (!pool) { pool = new pg.Pool({ connectionString: process.env.DATABASE_URL || process.env.POSTGRES_URL, max: 4, idleTimeoutMillis: 5000, connectionTimeoutMillis: 8000 }); pool.on('error', e => console.error('idle database client', e.message)); }
  return pool;
}
// Vercel's preview copies can share the live database, so a preview never adds the flags table or writes to it.
export const PREVIEW = process.env.VERCEL_ENV === 'preview';
// Tables create themselves the first time the game talks to a new database.
const SCHEMA = `
create table if not exists players (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  name text not null,
  name_key text not null unique,
  pass text not null,
  question smallint not null,
  answer text not null,
  reset_code text,
  reset_until timestamptz,
  points bigint not null default 0,
  save jsonb,
  rev integer not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists players_points on players (points desc);
create table if not exists sessions (
  token text primary key,
  player uuid not null references players(id) on delete cascade,
  expires_at timestamptz not null
);
create index if not exists sessions_player on sessions (player);
create table if not exists runs (
  id uuid primary key default gen_random_uuid(),
  player uuid references players(id) on delete cascade,
  kind text not null,
  day date,
  started_at timestamptz not null default now(),
  finished_at timestamptz,
  score integer,
  stages integer[]
);
create index if not exists runs_open on runs (started_at) where finished_at is null;
create table if not exists daily_scores (
  day date not null,
  player uuid not null references players(id) on delete cascade,
  score integer not null,
  at timestamptz not null default now(),
  primary key (day, player)
);
create index if not exists daily_rank on daily_scores (day, score desc, at);
create table if not exists hits (key text not null, at timestamptz not null default now());
create index if not exists hits_key on hits (key, at);`;
// One flag for each player on each world. Landing there again raises it afresh. The owner can take one down with `hidden`.
const FLAGS = `
create table if not exists world_flags (
  world text not null,
  player uuid not null references players(id) on delete cascade,
  country text not null,
  n integer not null default 1,
  hidden boolean not null default false,
  first_at timestamptz not null default now(),
  at timestamptz not null default now(),
  primary key (world, player)
);
create index if not exists world_flags_new on world_flags (world, at desc);`;
async function setup() {
  const c = await getPool().connect();
  try { const { rows } = await c.query("select to_regclass($1) is not null as ok", [PREVIEW ? 'hits' : 'world_flags']); if (!rows[0].ok) { await c.query('begin'); await c.query('select pg_advisory_xact_lock(7201969)'); await c.query(PREVIEW ? SCHEMA : SCHEMA + FLAGS); await c.query('commit'); } } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); }
}
const prepare = () => ready ||= setup().catch(e => { ready = null; throw e; });
export async function sql(text, params) { await prepare(); return (await getPool().query(text, params)).rows; }
export async function tx(fn) {
  await prepare(); const c = await getPool().connect();
  try { await c.query('begin'); const r = await fn(async (t, p) => (await c.query(t, p)).rows); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); }
}
export const close = () => pool?.end();
