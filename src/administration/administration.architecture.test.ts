import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { importsAnyOf, moduleImports } from '../test/moduleImports';

// @spec ADMIN-LAYER-001
describe('the Tenant Administration domain', () => {
  it('imports no React, HTTP, or outer layer', () => {
    const files = readdirSync('src/administration/domain')
      .filter((name) => /\.ts$/.test(name) && !/\.test\.ts$/.test(name))
      .map((name) => join('src/administration/domain', name));
    expect(files.length).toBeGreaterThan(0);
    for (const file of files) {
      const imports = moduleImports(file);
      expect(importsAnyOf(imports, ['react', 'react-dom', 'openapi-fetch']), file).toBe(false);
      expect(
        imports.filter((specifier) => /(application|infrastructure|ui|platform)\//.test(specifier)),
        file,
      ).toEqual([]);
    }
  });
});
