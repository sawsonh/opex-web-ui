import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const ASSETS = 'assets/';

/** A release's manifest: its bundle files under `assets/`, as sorted bucket keys. */
// @spec PIPE-DEPLOY-004
export function releaseManifest(files: readonly string[]): string[] {
  return files.filter((file) => file.startsWith(ASSETS)).sort();
}

/** The bucket's assets that neither the current nor the previous release uses; none without a previous release. */
// @spec PIPE-DEPLOY-005
export function staleAssets(
  keys: readonly string[],
  current: readonly string[],
  previous: readonly string[] | null,
): string[] {
  if (previous === null) return [];
  const kept = new Set([...current, ...previous]);
  return keys.filter((key) => key.startsWith(ASSETS) && !kept.has(key)).sort();
}

function filesUnder(dir: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(dir, join(entry.parentPath, entry.name)).split(sep).join('/'));
}

const readJson = (path: string): unknown => JSON.parse(readFileSync(path, 'utf8'));

function stringsOf(value: unknown, what: string): string[] {
  if (Array.isArray(value) && value.every((item) => typeof item === 'string')) return value;
  throw new Error(`${what} is not a list of keys`);
}

/** Keys from `aws s3api list-objects-v2 --output json`, which omits `Contents` when there are none. */
function listedKeys(listing: unknown): string[] {
  const contents = (listing as { Contents?: unknown } | null)?.Contents;
  if (contents === undefined) return [];
  if (!Array.isArray(contents)) throw new Error('the listing has no Contents list');
  return contents.map((item) => {
    const key = (item as { Key?: unknown }).Key;
    if (typeof key !== 'string') throw new Error('a listed object has no Key');
    return key;
  });
}

/**
 * `releaseAssets.ts manifest <dist>` prints a bundle's manifest as JSON;
 * `releaseAssets.ts stale <listing.json> <current.json> [previous.json]` prints the keys to delete, one per line.
 */
function main(args: readonly string[]): void {
  const [command, ...paths] = args;
  if (command === 'manifest' && paths[0] !== undefined) {
    process.stdout.write(`${JSON.stringify(releaseManifest(filesUnder(paths[0])))}\n`);
    return;
  }
  if (command === 'stale' && paths[0] !== undefined && paths[1] !== undefined) {
    const stale = staleAssets(
      listedKeys(readJson(paths[0])),
      stringsOf(readJson(paths[1]), 'the current manifest'),
      paths[2] === undefined ? null : stringsOf(readJson(paths[2]), 'the previous manifest'),
    );
    process.stdout.write(stale.map((key) => `${key}\n`).join(''));
    return;
  }
  throw new Error('usage: releaseAssets.ts manifest <dist> | stale <listing> <current> [previous]');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv.slice(2));
