// @vitest-environment node
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LOCAL_ADAPTER_MARKER, filesContaining } from './checkBundle.ts';

function bundle(files: Readonly<Record<string, string>>): string {
  const dir = mkdtempSync(join(tmpdir(), 'bundle-'));
  for (const [name, content] of Object.entries(files)) {
    mkdirSync(join(dir, name, '..'), { recursive: true });
    writeFileSync(join(dir, name), content);
  }
  return dir;
}

describe('the bundle guard', () => {
  // @spec PIPE-BUILD-002
  it("finds every file holding the LOCAL sign-in adapter's marker", () => {
    expect(LOCAL_ADAPTER_MARKER).toBe('local/start.sh');
    const dir = bundle({
      'index.html': '<html></html>',
      'assets/app-1.js': 'const a = 1;',
      'assets/local-2.js': 'restart the local stack with `local/start.sh`',
      'assets/nested/more-3.js': '"local/start.sh"',
    });
    expect(filesContaining(dir, LOCAL_ADAPTER_MARKER)).toEqual([
      'assets/local-2.js',
      'assets/nested/more-3.js',
    ]);
  });

  // @spec PIPE-BUILD-002
  it('finds nothing in a clean bundle', () => {
    const dir = bundle({ 'index.html': '<html></html>', 'assets/app-1.js': 'const a = 1;' });
    expect(filesContaining(dir, LOCAL_ADAPTER_MARKER)).toEqual([]);
  });
});
