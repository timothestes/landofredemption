// In-memory stand-ins for the two Supabase clients the tracker actions use.
//
// Unlike the canned-response chain in joinHostActions.test.ts, every filter is
// applied to seeded rows: a query that drops `.eq("tournament_id", …)` returns
// the wrong rows and the test fails. The user client also applies the
// production RLS as read from pg_policies on 2026-12-05:
//   - tournaments: visible to their host only;
//   - participants, rounds, matches, byes, tournament_decklists: visible to the
//     tournament's host only (the published-decklists policy reads tournaments
//     under the caller's RLS, so it never matches for anyone else);
//   - tournament_deck_submissions, tournament_judges, tournament_join_blocks,
//     tournament_judge_links, tournament_judge_blocks: grants revoked, so the
//     user client is refused (42501);
//   - everything else (profiles, decks): readable.
// Nothing here touches the network or a database.

export type Row = Record<string, any>;
export type Tables = Record<string, Row[]>;
type ClientKind = "user" | "admin";
type Filter = (row: Row) => boolean;
type Result = { data: any; error: { message: string; code?: string } | null; count: number | null };

export interface Write {
  client: ClientKind;
  table: string;
  op: "insert" | "upsert" | "update" | "delete";
  /** Rows the write changed. Zero when RLS or the filters matched nothing. */
  affected: number;
}

export interface Read {
  client: ClientKind;
  table: string;
}

const HOST_SCOPED = new Set(["participants", "rounds", "matches", "byes", "tournament_decklists"]);
const DEFAULT_DENY = new Set([
  "tournament_deck_submissions",
  "tournament_judges",
  "tournament_join_blocks",
  "tournament_judge_links",
  "tournament_judge_blocks",
]);

const clone = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const escapeRegExp = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/** A LIKE pattern as a case-insensitive RegExp: `%` any run, `_` one character, `\` escapes the next. */
function likeToRegExp(pattern: string): RegExp {
  let out = "";
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === "\\" && i + 1 < pattern.length) out += escapeRegExp(pattern[++i]);
    else if (c === "%") out += ".*";
    else if (c === "_") out += ".";
    else out += escapeRegExp(c);
  }
  return new RegExp(`^${out}$`, "is");
}

export class FakeDb {
  tables: Tables;
  writes: Write[] = [];
  reads: Read[] = [];
  /** Tables whose every query fails with this error. */
  failing = new Map<string, { message: string; code?: string }>();
  /** Tables whose writes fail (reads still work). */
  failingWrites = new Set<string>();

  constructor(tables: Tables = {}) {
    this.tables = clone(tables);
  }

  rows(table: string): Row[] {
    return (this.tables[table] ??= []);
  }

  /** The service-role client: no RLS. */
  admin() {
    return makeClient(this, "admin", null);
  }

  /** The caller's own client, signed in as `userId` (null: signed out). */
  user(userId: string | null) {
    return makeClient(this, "user", userId);
  }

  /** Writes that changed at least one row. */
  changes(client?: ClientKind): Write[] {
    return this.writes.filter((w) => w.affected > 0 && (!client || w.client === client));
  }
}

function makeClient(db: FakeDb, kind: ClientKind, userId: string | null) {
  return {
    auth: {
      getUser: async () => ({ data: { user: userId ? { id: userId } : null }, error: null }),
    },
    from: (table: string) => new Query(db, kind, userId, table),
  };
}

function one(r: Result, strict: boolean): Result {
  if (r.error) return { data: null, error: r.error, count: null };
  const rows: Row[] | null = r.data;
  if (rows == null) return { data: null, error: null, count: null };
  if (rows.length > 1) return { data: null, error: { code: "PGRST116", message: "multiple rows" }, count: null };
  if (rows.length === 0) {
    return strict
      ? { data: null, error: { code: "PGRST116", message: "no rows" }, count: null }
      : { data: null, error: null, count: null };
  }
  return { data: rows[0], error: null, count: null };
}

class Query implements PromiseLike<Result> {
  private op: "select" | "insert" | "upsert" | "update" | "delete" = "select";
  private returning = false;
  private payload: any = null;
  private upsertOpts: { onConflict?: string; ignoreDuplicates?: boolean } = {};
  private filters: Filter[] = [];
  private head = false;
  private wantCount = false;
  private orderBy: { col: string; ascending: boolean } | null = null;
  private max: number | null = null;

  constructor(
    private db: FakeDb,
    private kind: ClientKind,
    private userId: string | null,
    private table: string,
  ) {}

  select(_columns?: string, opts?: { count?: string; head?: boolean }) {
    if (this.op === "select") {
      this.head = opts?.head === true;
      this.wantCount = !!opts?.count;
    } else {
      this.returning = true;
    }
    return this;
  }
  insert(payload: Row | Row[]) {
    this.op = "insert";
    this.payload = payload;
    return this;
  }
  upsert(payload: Row | Row[], opts: { onConflict?: string; ignoreDuplicates?: boolean } = {}) {
    this.op = "upsert";
    this.payload = payload;
    this.upsertOpts = opts;
    return this;
  }
  update(patch: Row) {
    this.op = "update";
    this.payload = patch;
    return this;
  }
  delete() {
    this.op = "delete";
    return this;
  }
  eq(col: string, value: unknown) {
    this.filters.push((r) => r[col] === value);
    return this;
  }
  neq(col: string, value: unknown) {
    this.filters.push((r) => r[col] !== value);
    return this;
  }
  is(col: string, value: null | boolean) {
    this.filters.push((r) => (value === null ? r[col] == null : r[col] === value));
    return this;
  }
  not(col: string, operator: string, value: unknown) {
    if (operator !== "is") throw new Error(`fake: not(${operator}) is not supported`);
    this.filters.push((r) => (value === null ? r[col] != null : r[col] !== value));
    return this;
  }
  in(col: string, values: unknown[]) {
    this.filters.push((r) => values.includes(r[col]));
    return this;
  }
  ilike(col: string, pattern: string) {
    const re = likeToRegExp(pattern);
    this.filters.push((r) => typeof r[col] === "string" && re.test(r[col]));
    return this;
  }
  order(col: string, opts?: { ascending?: boolean }) {
    this.orderBy = { col, ascending: opts?.ascending !== false };
    return this;
  }
  limit(n: number) {
    this.max = n;
    return this;
  }
  maybeSingle(): Promise<Result> {
    return this.run().then((r) => one(r, false));
  }
  single(): Promise<Result> {
    return this.run().then((r) => one(r, true));
  }
  then<A = Result, B = never>(
    onFulfilled?: ((value: Result) => A | PromiseLike<A>) | null,
    onRejected?: ((reason: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return this.run().then(onFulfilled, onRejected);
  }

  private visible(row: Row): boolean {
    if (this.kind === "admin") return true;
    if (this.userId == null) return !HOST_SCOPED.has(this.table) && this.table !== "tournaments";
    if (this.table === "tournaments") return row.host_id === this.userId;
    if (HOST_SCOPED.has(this.table)) {
      return this.db.rows("tournaments").some((t) => t.id === row.tournament_id && t.host_id === this.userId);
    }
    return true;
  }

  private async run(): Promise<Result> {
    const failure = this.db.failing.get(this.table);
    if (failure) return { data: null, error: failure, count: null };
    if (this.kind === "user" && DEFAULT_DENY.has(this.table)) {
      return { data: null, error: { code: "42501", message: `permission denied for table ${this.table}` }, count: null };
    }
    if (this.op !== "select" && this.db.failingWrites.has(this.table)) {
      return { data: null, error: { message: `write to ${this.table} failed` }, count: null };
    }
    const all = this.db.rows(this.table);
    const matching = () => all.filter((r) => this.visible(r) && this.filters.every((f) => f(r)));
    const record = (op: Write["op"], affected: number) =>
      this.db.writes.push({ client: this.kind, table: this.table, op, affected });

    switch (this.op) {
      case "select": {
        this.db.reads.push({ client: this.kind, table: this.table });
        let rows = matching();
        if (this.orderBy) {
          const { col, ascending } = this.orderBy;
          rows = [...rows].sort((a, b) => (a[col] < b[col] ? -1 : a[col] > b[col] ? 1 : 0) * (ascending ? 1 : -1));
        }
        if (this.max != null) rows = rows.slice(0, this.max);
        return { data: this.head ? null : rows.map(clone), error: null, count: this.wantCount ? rows.length : null };
      }
      case "insert": {
        const items: Row[] = (Array.isArray(this.payload) ? this.payload : [this.payload]).map(clone);
        if (!items.every((r) => this.visible(r))) {
          record("insert", 0);
          return { data: null, error: { code: "42501", message: "new row violates row-level security policy" }, count: null };
        }
        all.push(...items);
        record("insert", items.length);
        return { data: this.returning ? items.map(clone) : null, error: null, count: null };
      }
      case "upsert": {
        const items: Row[] = (Array.isArray(this.payload) ? this.payload : [this.payload]).map(clone);
        const keys = (this.upsertOpts.onConflict ?? "id").split(",").map((k) => k.trim());
        const out: Row[] = [];
        for (const item of items) {
          const existing = all.find((r) => keys.every((k) => r[k] === item[k]));
          if (existing) {
            if (this.upsertOpts.ignoreDuplicates) continue;
            Object.assign(existing, item);
            out.push(clone(existing));
          } else {
            all.push(item);
            out.push(clone(item));
          }
        }
        record("upsert", out.length);
        return { data: this.returning ? out : null, error: null, count: null };
      }
      case "update": {
        const targets = matching();
        for (const t of targets) Object.assign(t, clone(this.payload));
        record("update", targets.length);
        return { data: this.returning ? targets.map(clone) : null, error: null, count: null };
      }
      case "delete": {
        const targets = matching();
        for (const t of targets) all.splice(all.indexOf(t), 1);
        record("delete", targets.length);
        return { data: this.returning ? targets.map(clone) : null, error: null, count: null };
      }
    }
  }
}
