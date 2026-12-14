/** The catalog entry is plain data; it doesn't load the page. */
export { DEVELOPMENT_VELOCITY_CATALOG } from './domain/metrics';

/** Lazy entry point: the page is its own chunk. */
export const loadDevelopmentVelocityPage = () => import('./ui/DevelopmentVelocityPage');
