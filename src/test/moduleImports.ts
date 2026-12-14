import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** The module specifiers a source file imports, for dependency-rule tests. */
export function moduleImports(pathFromRoot: string): string[] {
  const source = readFileSync(resolve(process.cwd(), pathFromRoot), 'utf8');
  const specifiers = [
    ...source.matchAll(/\bfrom\s+['"]([^'"]+)['"]|\bimport\s*\(\s*['"]([^'"]+)['"]/g),
  ];
  return specifiers.map((match) => match[1] ?? match[2] ?? '');
}

/** True when any specifier names one of the given packages or a subpath of one. */
export function importsAnyOf(imports: readonly string[], packages: readonly string[]): boolean {
  return imports.some((specifier) =>
    packages.some((name) => specifier === name || specifier.startsWith(`${name}/`)),
  );
}
