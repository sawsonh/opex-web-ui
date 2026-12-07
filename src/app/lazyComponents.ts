import { lazy, type ComponentType, type LazyExoticComponent } from 'react';
import type { LazyComponent } from './areaDescriptor';

const loaded = new Map<LazyComponent, LazyExoticComponent<ComponentType>>();

/** One lazy component per loader, so an area's code is requested once. */
// @spec SHELL-COMP-003
export function lazyComponent(load: LazyComponent): LazyExoticComponent<ComponentType> {
  let component = loaded.get(load);
  if (component === undefined) {
    component = lazy(load);
    loaded.set(load, component);
  }
  return component;
}

/** Forgets a loader's component, so a retry requests its code again after a failure. */
export function forgetLazyComponent(load: LazyComponent): void {
  loaded.delete(load);
}

/** Whether an error is the browser failing to fetch a code chunk, as after a new release. */
export function isChunkLoadError(error: unknown): boolean {
  return (
    error instanceof TypeError &&
    /dynamically imported module|Importing a module script failed/i.test(error.message)
  );
}
