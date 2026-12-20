import type { ProfileConfig } from '../platform/config/profileConfig';

/** Failures show their request line on a developer's machine only: paths carry tenant ids. */
// @spec SHELL-FAIL-007
export function failureDetailEnabled(config: ProfileConfig): boolean {
  return config.profile === 'LOCAL';
}
