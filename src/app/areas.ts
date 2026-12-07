import type { AreaDescriptor, PageDescriptor } from './areaDescriptor';
import { SIGN_IN_PAGES } from './sign-in/signInPages';

/** Every area, in navigation order. */
export const AREAS: readonly AreaDescriptor[] = [];

/** Every page that is not an area. */
export const PAGES: readonly PageDescriptor[] = [...SIGN_IN_PAGES];
