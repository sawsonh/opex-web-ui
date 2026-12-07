/** Lazy entry points; nothing else is imported here, so each page is its own chunk. */
export const loadRequestAccessPage = () => import('./ui/RequestAccessPage');
export const loadAccessRequestsList = () => import('./ui/AccessRequestsList');
