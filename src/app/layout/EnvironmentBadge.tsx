import { useShell } from '../shellContext';

/** The profile's name beside the logo, except in PROD; the only reader of `profile`. */
// @spec SHELL-LAYOUT-001, CFG-013
export function EnvironmentBadge() {
  const { config } = useShell();
  if (config.profile === 'PROD') return null;
  return <span className="environment-badge">{config.profile}</span>;
}
