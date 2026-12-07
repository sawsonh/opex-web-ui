import type { ProfileEnv } from '../platform/config/profileConfig';

export interface Started {
  stop(): void;
}

export function bootstrap(_env: ProfileEnv, _container: HTMLElement): Promise<Started> {
  return Promise.reject(new Error('Not implemented'));
}
