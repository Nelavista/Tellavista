#!/usr/bin/env node
/**
 * Mobile/web drift check (ADR-0012).
 *
 * Every API path the student web app calls must also be called by the mobile
 * app, unless it is on the allow-list below with a reason. A new web feature
 * that skips mobile fails CI here instead of being found after a store release.
 *
 * Usage: node tools/check_mobile_drift.mjs [--list]
 *   --list  print every API path with its web, admin and mobile callers.
 *
 * The match is textual: a path literal such as '/work/assignments/${id}/start'
 * in non-test source. It is deliberately simple; a false "missing" is fixed by
 * calling the path through a literal, not by loosening the check.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Web-only on purpose. Keep each reason short and true. */
const WEB_ONLY = new Map([
  ['/newsletter/subscribe', 'public footer form for visitors without an account'],
  ['/newsletter/confirm', 'link in a confirmation email; opens the web page'],
  ['/newsletter/unsubscribe', 'link in a newsletter email; opens the web page'],
  ['/platform/impact', 'public marketing page'],
  ['/talent/share/{token}', 'the public share page a company opens in a browser'],
  ['/talent-requests', 'employer "hire talent" form on the public site, for companies, not students'],
  ['/me/languages', 'language profile editing ships after 1.0 (ADR-0012 amendment)'],
]);

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    if (name === 'node_modules' || name === 'dist' || name === 'generated') continue;
    const full = join(dir, name);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(name) && !/\.test\./.test(name)) out.push(readFileSync(full, 'utf8'));
  }
  return out;
}

function apiPaths() {
  const schema = readFileSync(join(root, 'packages/api-client/src/generated/schema.d.ts'), 'utf8');
  const paths = [];
  for (const match of schema.matchAll(/^ {4}"\/v1([^"]*)": \{/gm)) paths.push(match[1] || '/');
  return [...new Set(paths)].sort();
}

function matcher(path) {
  const body = path
    .split(/(\{[^}]+\})/)
    .map((part) =>
      part.startsWith('{') ? '(?:\\$\\{[^}]+\\}|[A-Za-z0-9_.-]+)' : part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'),
    )
    .join('');
  return new RegExp(`['"\`]${body}(?=['"\`?$])`);
}

const sources = {
  web: walk(join(root, 'apps/web/src')).join('\n'),
  admin: walk(join(root, 'apps/admin/src')).join('\n'),
  mobile: [...walk(join(root, 'apps/mobile/src')), readFileSync(join(root, 'apps/mobile/App.tsx'), 'utf8')].join('\n'),
};

const rows = apiPaths().map((path) => {
  const rx = matcher(path);
  return { path, web: rx.test(sources.web), admin: rx.test(sources.admin), mobile: rx.test(sources.mobile) };
});

if (process.argv.includes('--list')) {
  const mark = (on) => (on ? 'yes' : '-');
  for (const row of rows) console.log(`${row.path}\tweb:${mark(row.web)}\tadmin:${mark(row.admin)}\tmobile:${mark(row.mobile)}`);
}

const missing = rows.filter((row) => row.web && !row.mobile && !WEB_ONLY.has(row.path));
const stale = [...WEB_ONLY.keys()].filter((path) => {
  const row = rows.find((r) => r.path === path);
  return !row || row.mobile || !row.web;
});

if (stale.length) {
  console.error('Allow-list entries that no longer apply (remove them):');
  for (const path of stale) console.error(`  ${path}`);
}
if (missing.length) {
  console.error('Web calls these API paths but mobile does not (ADR-0012):');
  for (const row of missing) console.error(`  ${row.path}`);
  console.error('Build the mobile screen, or add the path to WEB_ONLY in tools/check_mobile_drift.mjs with a reason.');
}
if (missing.length || stale.length) process.exit(1);
console.log(`Mobile drift check passed: ${rows.filter((r) => r.web).length} web paths, ${WEB_ONLY.size} web-only by design.`);
