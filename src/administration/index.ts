/** Lazy entry points; nothing else is imported here, so each page is its own chunk. */
export const loadSettingsPage = () => import('./ui/SettingsPage');
export const loadTenantsPage = () => import('./ui/TenantsPage');
