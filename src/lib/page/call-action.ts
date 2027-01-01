import type { ActionResult } from './types';

/** A server action rejects when the network drops; report that like any other outage. */
export function callAction<T>(action: Promise<ActionResult<T>>): Promise<ActionResult<T>> {
  return action.catch(() => ({ ok: false, error: 'unavailable' }) as const);
}
