import type { Database } from './database.types';
import type { Supabase } from '@/lib/supabase';
import type { ProductEvent } from '@/domain/events';

const EVENT_SELECT = 'id, library_item_id, event_type, from_status, to_status, occurred_at, metadata' as const;

/** Your latest history, newest first. Rows are private to their owner (RLS). */
export async function listRecentEvents(client: Supabase, limit = 5): Promise<ProductEvent[]> {
  const { data, error } = await client
    .from('product_events')
    .select(EVENT_SELECT)
    .order('occurred_at', { ascending: false })
    .limit(limit);
  if (error) throw error;
  return (data ?? []).map(eventOf);
}

/** Every time you opened one or used one up: how long each lasted is worked out from these (D127). */
export async function listBottleEvents(client: Supabase): Promise<ProductEvent[]> {
  const { data, error } = await client
    .from('product_events')
    .select(EVENT_SELECT)
    .or('event_type.in.(opened,finished),and(event_type.eq.added,to_status.eq.finished)')
    .order('occurred_at', { ascending: false })
    .limit(1000);
  if (error) throw error;
  return (data ?? []).map(eventOf);
}

type EventRow = Pick<
  Database['public']['Tables']['product_events']['Row'],
  'id' | 'library_item_id' | 'event_type' | 'from_status' | 'to_status' | 'occurred_at' | 'metadata'
>;
function eventOf(r: EventRow): ProductEvent {
  return {
    id: r.id,
    libraryItemId: r.library_item_id,
    type: r.event_type,
    from: r.from_status,
    to: r.to_status,
    at: r.occurred_at,
    ...metaOf(r.metadata),
  };
}

/** The archive reason and lent-to name an 'archived' event carries (D37), and the day an 'opened' one says. */
function metaOf(m: unknown): { reason?: string; lentTo?: string; openedOn?: string } {
  if (typeof m !== 'object' || m === null || Array.isArray(m)) return {};
  const o = m as Record<string, unknown>;
  return {
    ...(typeof o.reason === 'string' ? { reason: o.reason } : {}),
    ...(typeof o.lent_to === 'string' ? { lentTo: o.lent_to } : {}),
    ...(typeof o.opened_on === 'string' ? { openedOn: o.opened_on } : {}),
  };
}
