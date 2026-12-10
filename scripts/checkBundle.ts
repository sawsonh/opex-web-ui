import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Text only the LOCAL sign-in adapter carries; a deployed bundle must not contain it. */
export const LOCAL_ADAPTER_MARKER = 'dotnet user-jwts';

/** The files under `dir` whose contents include `text`, as sorted paths relative to `dir`. */
export function filesContaining(dir: string, text: string): string[] {
  return readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((path) => readFileSync(path, 'utf8').includes(text))
    .map((path) => relative(dir, path).split(sep).join('/'))
    .sort();
}

/** `checkBundle.ts <dist>` exits non-zero, naming the files, when the bundle holds the LOCAL adapter. */
// @spec PIPE-BUILD-002
function main(dir: string | undefined): void {
  if (dir === undefined) throw new Error('usage: checkBundle.ts <dist>');
  const found = filesContaining(dir, LOCAL_ADAPTER_MARKER);
  if (found.length === 0) {
    console.log(`Bundle guard: no LOCAL sign-in adapter in ${dir}.`);
    return;
  }
  console.error(
    `Bundle guard: the LOCAL sign-in adapter is in:\n${found.map((f) => `  ${f}`).join('\n')}`,
  );
  process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main(process.argv[2]);
