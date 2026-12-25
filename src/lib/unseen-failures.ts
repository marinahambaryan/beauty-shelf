import type { Mutation, MutationCache, MutationObserver, QueryClient } from '@tanstack/react-query';

import { toAppError } from './errors';
import { showToast } from './toast';

type AnyObserver = MutationObserver<unknown, unknown, unknown, unknown>;
type AnyMutation = Mutation<unknown, unknown, unknown, unknown>;

/** The product a save was about, from what the save was given. */
function nameOf(variables: unknown, client: QueryClient): string | null {
  if (typeof variables !== 'object' || variables === null) return null;
  const v = variables as { id?: unknown; productId?: unknown; name?: unknown; entry?: { name?: unknown }; before?: { name?: unknown } };
  for (const name of [v.entry?.name, v.before?.name, v.name]) if (typeof name === 'string' && name) return name;
  const library = client.getQueryData<{ id: string; name: string; productId?: string | null }[]>(['library']);
  return library?.find((e) => e.id === v.id || (Boolean(v.productId) && e.productId === v.productId))?.name ?? null;
}

/**
 * A page shows its own failed saves. If you left it while it was still saving (a slow connection),
 * nothing did, and the change looked made: this says it at the bottom of whatever is open.
 */
export function tellUnseenFailures(client: QueryClient, cache: MutationCache = client.getMutationCache()) {
  const watchedBy = new WeakMap<AnyMutation, AnyObserver>();
  const told = new WeakSet<AnyMutation>();
  return cache.subscribe((event) => {
    const mutation = event.mutation as AnyMutation | undefined;
    if (!mutation) return;
    if (event.type === 'observerAdded') watchedBy.set(mutation, event.observer as unknown as AnyObserver);
    if (event.type !== 'updated' || event.action.type !== 'error' || told.has(mutation)) return;
    // A page that has since started another save still listens, and answers for this one itself.
    if (watchedBy.get(mutation)?.hasListeners() !== false) return;
    told.add(mutation);
    showToast(`${nameOf(mutation.state.variables, client) ?? 'Your last change'}: ${toAppError(event.action.error).message}`);
  });
}
