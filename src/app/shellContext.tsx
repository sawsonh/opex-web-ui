import { createContext, useContext } from 'react';
import type { ShellDependencies } from './shell';

export const ShellContext = createContext<ShellDependencies | null>(null);

export function useShell(): ShellDependencies {
  const dependencies = useContext(ShellContext);
  if (dependencies === null) throw new Error('useShell is used outside the shell.');
  return dependencies;
}
