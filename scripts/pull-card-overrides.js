#!/usr/bin/env node

/**
 * Sync catalog admin edits from Supabase into scripts/data/card-overrides.json,
 * then regenerate the card catalog (parse-carddata.js applies the overrides
 * LAST, winning over upstream and forge-released rows).
 *
 * Covers all three catalog tables: card_overrides, card_aliases and
 * card_image_versions. Every one of them is rewritten wholesale, so a table
 * this script forgets is a table the next pull silently deletes from the
 * overlay.
 *
 * Usage:
 *   node scripts/pull-card-overrides.js
 *   OR
 *   make pull-card-overrides
 *
 * Env: NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY from .env.local.
 * Worktree caveat: .env.local is gitignored and does not follow `git worktree add`
 * — run from the main checkout or copy the file first.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
require('dotenv').config({ path: path.join(__dirname, '../.env.local') });

const { createClient } = require('@supabase/supabase-js');

const outPath = path.join(__dirname, 'data/card-overrides.json');
const PAGE = 1000;

// Every table here is rewritten wholesale into the overlay, so a short read
// DELETES rows on the next deploy. PostgREST returns at most 1000 rows per
// request with no error — even when .range() asks for more — so read in pages
// and refuse to write unless the rows add up to the table's exact count.
// `order` must be unique per row, or rows can slip between pages.
async function readAll(supabase, table, columns, order) {
  const rows = [];
  let total = null;
  for (let from = 0; ; from += PAGE) {
    let query = supabase.from(table).select(columns, { count: 'exact' });
    for (const col of order) query = query.order(col, { ascending: true });
    const { data, error, count } = await query.range(from, from + PAGE - 1);
    if (error) throw new Error(`Could not read ${table}: ${error.message}`);
    total = count;
    rows.push(...(data ?? []));
    if ((data ?? []).length < PAGE) break;
  }
  if (total === null || rows.length !== total) {
    throw new Error(`${table}: read ${rows.length} row(s) but the table has ${total} — refusing to write`);
  }
  return rows;
}

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) {
    console.error(
      '❌ NEXT_PUBLIC_SUPABASE_URL / SUPABASE_SERVICE_ROLE_KEY missing. ' +
        'Run from the main checkout (worktrees do not carry .env.local).'
    );
    process.exit(1);
  }
  const supabase = createClient(url, key);

  const overrideRows = await readAll(supabase, 'card_overrides', 'card_name, set_code, fields, note', [
    'card_name',
    'set_code',
  ]);
  const aliasRows = await readAll(supabase, 'card_aliases', 'alias, card_name, set_code', ['alias', 'id']);
  const imageRows = await readAll(supabase, 'card_image_versions', 'img_file, version', ['img_file']);

  const overrides = (overrideRows ?? [])
    .map((r) => ({ name: r.card_name, set: r.set_code, fields: r.fields ?? {}, note: r.note ?? '' }))
    .sort((a, b) => `${a.name}|${a.set}`.localeCompare(`${b.name}|${b.set}`));

  const aliases = (aliasRows ?? [])
    .map((r) => ({ alias: r.alias, name: r.card_name, set: r.set_code }))
    .sort((a, b) => a.alias.localeCompare(b.alias));

  const imageVersions = {};
  for (const r of imageRows ?? []) imageVersions[r.img_file] = r.version;

  fs.writeFileSync(outPath, JSON.stringify({ overrides, aliases, imageVersions }, null, 2) + '\n');
  console.log(
    `✅ Wrote ${path.relative(process.cwd(), outPath)} — ${overrides.length} override(s), ` +
      `${aliases.length} alias(es), ${Object.keys(imageVersions).length} image version(s)`
  );

  execFileSync('node', [path.join(__dirname, 'parse-carddata.js')], { stdio: 'inherit' });
}

main().catch((e) => {
  console.error(`❌ ${e.message}`);
  process.exit(1);
});
