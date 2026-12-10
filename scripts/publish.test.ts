// @vitest-environment node
import { execFileSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';

const PUBLISH = join(import.meta.dirname, 'publish.sh');
const BUCKET = 'opex-qa-web-ui';
const IMMUTABLE = 'public, max-age=31536000, immutable';

/**
 * A stand-in for the AWS CLI's S3 commands, keeping objects as files under FAKE_BUCKET_DIR and
 * logging every write and delete to FAKE_AWS_LOG, one JSON object per line.
 */
const FAKE_AWS = String.raw`#!/usr/bin/env node
const fs = require('node:fs');
const path = require('node:path');
const root = process.env.FAKE_BUCKET_DIR;
const logFile = process.env.FAKE_AWS_LOG;
const args = process.argv.slice(2);
const log = (entry) => fs.appendFileSync(logFile, JSON.stringify(entry) + '\n');
const option = (name) => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };
const options = (name) => args.flatMap((a, i) => (a === name ? [args[i + 1]] : []));
const keyOf = (uri) => uri.replace(/^s3:\/\/[^/]+\/?/, '');
const objectPath = (key) => path.join(root, key);
const glob = (pattern) => new RegExp('^' + pattern.replace(/[.]/g, '\\.').replace(/\*/g, '.*') + '$');
const walk = (dir, base = '') => fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? walk(path.join(dir, e.name), base + e.name + '/') : [base + e.name]);
const put = (key, body) => {
  fs.mkdirSync(path.dirname(objectPath(key)), { recursive: true });
  fs.writeFileSync(objectPath(key), body);
  log({ op: 'put', key, cacheControl: option('--cache-control') ?? null });
};
const [service, command] = args;
const positional = args.slice(2).filter((a, i, all) => !a.startsWith('--') && !(all[i - 1] ?? '').startsWith('--'));
if (service === 's3' && command === 'cp') {
  const [source, target] = positional;
  if (args.includes('--recursive')) {
    const excluded = options('--exclude').map(glob);
    for (const file of walk(source).filter((f) => !excluded.some((re) => re.test(f)))) {
      put(path.posix.join(keyOf(target), file), fs.readFileSync(path.join(source, file)));
    }
  } else if (source.startsWith('s3://')) {
    if (!fs.existsSync(objectPath(keyOf(source)))) { console.error('404'); process.exit(1); }
    const body = fs.readFileSync(objectPath(keyOf(source)));
    if (target === '-') process.stdout.write(body); else fs.writeFileSync(target, body);
  } else {
    put(keyOf(target), source === '-' ? fs.readFileSync(0) : fs.readFileSync(source));
  }
} else if (service === 's3' && command === 'ls') {
  process.exit(fs.existsSync(objectPath(keyOf(positional[0]))) ? 0 : 1);
} else if (service === 's3' && command === 'rm') {
  fs.rmSync(objectPath(keyOf(positional[0])));
  log({ op: 'delete', key: keyOf(positional[0]) });
} else if (service === 's3api' && command === 'list-objects-v2') {
  const prefix = option('--prefix');
  const keys = fs.existsSync(root) ? walk(root).filter((k) => k.startsWith(prefix)) : [];
  process.stdout.write(JSON.stringify(keys.length === 0 ? {} : { Contents: keys.map((Key) => ({ Key })) }));
} else {
  console.error('fake aws: unsupported ' + args.join(' '));
  process.exit(2);
}
`;

interface Entry {
  readonly op: 'put' | 'delete';
  readonly key: string;
  readonly cacheControl?: string | null;
}

let bucketDir: string;
let logFile: string;
let binDir: string;

beforeEach(() => {
  const root = mkdtempSync(join(tmpdir(), 'publish-'));
  bucketDir = join(root, 'bucket');
  logFile = join(root, 'aws.log');
  binDir = join(root, 'bin');
  mkdirSync(bucketDir);
  mkdirSync(binDir);
  writeFileSync(logFile, '');
  writeFileSync(join(binDir, 'aws'), FAKE_AWS);
  chmodSync(join(binDir, 'aws'), 0o755);
});

function bundle(files: readonly string[]): string {
  const dir = mkdtempSync(join(tmpdir(), 'dist-'));
  for (const file of files) {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), `contents of ${file}`);
  }
  return dir;
}

function publish(dist: string, sha: string): Entry[] {
  writeFileSync(logFile, '');
  execFileSync('bash', [PUBLISH, BUCKET, dist, sha], {
    env: {
      ...process.env,
      PATH: `${binDir}:${process.env['PATH'] ?? ''}`,
      FAKE_BUCKET_DIR: bucketDir,
      FAKE_AWS_LOG: logFile,
    },
    stdio: 'pipe',
  });
  return readFileSync(logFile, 'utf8')
    .split('\n')
    .filter((line) => line !== '')
    .map((line) => JSON.parse(line) as Entry);
}

const object = (key: string) => readFileSync(join(bucketDir, key), 'utf8');
const stored = (key: string) => existsSync(join(bucketDir, key));
const FIRST = ['index.html', 'favicon.svg', 'assets/app-1.js', 'assets/app-1.css'];
const SECOND = ['index.html', 'favicon.svg', 'assets/app-2.js', 'assets/app-1.css'];
const THIRD = ['index.html', 'favicon.svg', 'assets/app-3.js', 'assets/app-3.css'];

describe('publishing a release', () => {
  // @spec PIPE-DEPLOY-003
  it('uploads assets first, then other files, then index.html, each with its caching', () => {
    const entries = publish(bundle(FIRST), 'sha1');
    const puts = entries.filter((entry) => entry.op === 'put').map((entry) => entry.key);
    const position = (key: string) => puts.indexOf(key);

    expect(position('assets/app-1.js')).toBeLessThan(position('favicon.svg'));
    expect(position('assets/app-1.css')).toBeLessThan(position('favicon.svg'));
    expect(position('favicon.svg')).toBeLessThan(position('index.html'));
    for (const entry of entries.filter((e) => e.op === 'put' && e.key.startsWith('assets/'))) {
      expect(entry.cacheControl, entry.key).toBe(IMMUTABLE);
    }
    for (const key of ['favicon.svg', 'index.html']) {
      expect(entries.filter((e) => e.key === key).map((e) => e.cacheControl)).toEqual(['no-cache']);
    }
  });

  // @spec PIPE-DEPLOY-004
  it('records its manifest and becomes the current release after uploading', () => {
    const entries = publish(bundle(FIRST), 'sha1');
    const keys = entries.map((entry) => entry.key);

    expect(JSON.parse(object('.releases/sha1.json'))).toEqual([
      'assets/app-1.css',
      'assets/app-1.js',
    ]);
    expect(object('.releases/current').trim()).toBe('sha1');
    expect(keys.indexOf('.releases/sha1.json')).toBeGreaterThan(keys.indexOf('index.html'));
    expect(keys.indexOf('.releases/current')).toBeGreaterThan(keys.indexOf('.releases/sha1.json'));
  });

  // @spec PIPE-DEPLOY-005
  it('deletes nothing on the first release', () => {
    const entries = publish(bundle(FIRST), 'sha1');
    expect(entries.filter((entry) => entry.op === 'delete')).toEqual([]);
  });

  // @spec PIPE-DEPLOY-005
  it("keeps the previous release's assets and deletes older ones, only after recording", () => {
    publish(bundle(FIRST), 'sha1');
    expect(publish(bundle(SECOND), 'sha2').filter((entry) => entry.op === 'delete')).toEqual([]);
    expect(stored('assets/app-1.js')).toBe(true);

    const entries = publish(bundle(THIRD), 'sha3');
    const deletes = entries.filter((entry) => entry.op === 'delete').map((entry) => entry.key);

    // app-1.css is still used by the second release, which is now the previous one.
    expect(deletes).toEqual(['assets/app-1.js']);
    for (const key of [
      'assets/app-1.css',
      'assets/app-2.js',
      'assets/app-3.js',
      'assets/app-3.css',
    ]) {
      expect(stored(key), key).toBe(true);
    }
    const keys = entries.map((entry) => entry.key);
    const firstDelete = entries.findIndex((entry) => entry.op === 'delete');
    expect(firstDelete).toBeGreaterThan(keys.indexOf('.releases/current'));
  });
});
