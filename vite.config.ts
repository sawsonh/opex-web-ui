import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { validateProfileEnv } from './src/platform/config/profileConfig';

// @spec CFG-009
export default defineConfig(({ command, mode }) => {
  if (command === 'build') validateProfileEnv(loadEnv(mode, process.cwd(), 'VITE_'));
  return {
    plugins: [react()],
  };
});
