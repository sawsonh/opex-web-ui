import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterEach } from 'vitest';

// Testing Library unmounts after each test only when test globals are on; they are not here.
afterEach(() => {
  cleanup();
});

// Lazy chunks load slowly under coverage; give findBy/waitFor room before they fail.
configure({ asyncUtilTimeout: 3000 });
