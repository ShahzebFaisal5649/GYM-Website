// Postgres access. DATABASE_URL in production; an embedded PGlite for local work and tests.
import { SCHEMA, SCHEMA_VERSION, seed } from "./schema.js";

// The database is shared with other apps, so every table lives in the "gym" schema. Table names are
// qualified here because a pooled connection cannot rely on a session search_path.
const TABLES = "meta|settings|users|sessions|rate_limits|coaches|classes|slots|cancellations|bookings|pt_bookings|plans|workouts|lifts|meals|daily|measurements|goals|equipment|reservations|posts|likes|comments|challenges|members_in|checkins|messages|notifications|payments|passes|visits|routines|set_logs|freezes";
const TABLE_REF = new RegExp(`\\b(from|join|into|update|references|on|table if not exists)\\s+(${TABLES})\\b`, "gi");
export const qualify = (sql) => sql.replace(TABLE_REF, "$1 gym.$2");

const DATE = 1082, NUMERIC = 1700, INT8 = 20, TIMESTAMPTZ = 1184;
const iso = (v) => new Date(v).toISOString();

async function connectPg(url) {
  const pg = (await import("pg")).default;
  pg.types.setTypeParser(DATE, (v) => v);
  pg.types.setTypeParser(NUMERIC, Number);
  pg.types.setTypeParser(INT8, Number);
  pg.types.setTypeParser(TIMESTAMPTZ, iso);
  const local = /@(localhost|127\.0\.0\.1)/.test(url);
  const pool = new pg.Pool({ connectionString: url, max: 3, ssl: local || /sslmode=/.test(url) ? undefined : { rejectUnauthorized: true } });
  const wrap = (c) => async (sql, params = []) => (await c.query(qualify(sql), params)).rows;
  return {
    query: wrap(pool),
    async tx(fn) {
      const client = await pool.connect();
      try {
        await client.query("begin");
        const out = await fn(wrap(client));
        await client.query("commit");
        return out;
      } catch (e) {
        await client.query("rollback");
        throw e;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

export async function connectPglite(dir) {
  // The name is built at run time so the production bundle never includes PGlite.
  const name = ["@electric-sql", "pglite"].join("/");
  const { PGlite } = await import(name);
  const db = new PGlite({ dataDir: dir, parsers: { [DATE]: (v) => v, [NUMERIC]: Number, [INT8]: Number, [TIMESTAMPTZ]: iso } });
  const wrap = (c) => async (sql, params = []) => (await c.query(qualify(sql), params)).rows;
  return {
    query: wrap(db),
    tx: (fn) => db.transaction((t) => fn(wrap(t))),
    close: () => db.close(),
  };
}

// Creates or upgrades the schema. The version check makes the usual cold start two queries, and an
// advisory lock stops two instances creating tables at once.
export async function migrate(db) {
  const current = async (q) => {
    const [found] = await q("select to_regclass('gym.meta') is not null as ok");
    if (!found.ok) return 0;
    const [row] = await q("select version from gym.meta");
    return row?.version || 0;
  };
  if ((await current(db.query)) >= SCHEMA_VERSION) return db;
  await db.tx(async (q) => {
    await q("select pg_advisory_xact_lock(72700431)");
    const version = await current(q);
    if (version >= SCHEMA_VERSION) return;
    await q("create schema if not exists gym");
    for (const statement of SCHEMA) await q(statement);
    if (!version) await seed(q);
    await q("insert into meta (id, version) values (1, $1) on conflict (id) do update set version=excluded.version", [SCHEMA_VERSION]);
  });
  return db;
}

let shared;
export function getDb() {
  shared ??= (async () => {
    const url = process.env.DATABASE_URL || process.env.POSTGRES_URL;
    if (url) return migrate(await connectPg(url));
    if (process.env.VERCEL || process.env.NODE_ENV === "production") return null;
    return migrate(await connectPglite(process.env.PGLITE_DIR));
  })().catch((e) => { shared = undefined; throw e; });
  return shared;
}
