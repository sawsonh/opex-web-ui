// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { releaseManifest, staleAssets } from './releaseAssets.ts';

describe('a release manifest', () => {
  // @spec PIPE-DEPLOY-004
  it("lists the bundle's assets as bucket keys, in order", () => {
    expect(
      releaseManifest(['index.html', 'assets/b-2.js', 'favicon.svg', 'assets/a-1.css']),
    ).toEqual(['assets/a-1.css', 'assets/b-2.js']);
  });
});

describe('stale assets', () => {
  const listed = ['assets/old-0.js', 'assets/prev-1.js', 'assets/cur-2.js', 'assets/shared-3.js'];

  // @spec PIPE-DEPLOY-005
  it('are the assets that neither the current nor the previous release lists', () => {
    expect(
      staleAssets(
        listed,
        ['assets/cur-2.js', 'assets/shared-3.js'],
        ['assets/prev-1.js', 'assets/shared-3.js'],
      ),
    ).toEqual(['assets/old-0.js']);
  });

  // @spec PIPE-DEPLOY-005
  it('are none when there is no previous release', () => {
    expect(staleAssets(listed, ['assets/cur-2.js'], null)).toEqual([]);
  });

  it('never include a key outside assets/', () => {
    expect(staleAssets(['index.html', '.releases/abc.json'], [], [])).toEqual([]);
  });
});
