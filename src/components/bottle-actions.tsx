import { useQueryClient } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import type { LibraryEntry } from '@/data/library';
import {
  undoneMessage,
  useAddTwin,
  useRemoveWithUndo,
  useRoutine,
  useShelfSpots,
  useTakeBackAdd,
  useTakeOutOfHave,
  useUndoLeftHave,
  useUpdateItem,
} from '@/data/mutations';
import { keys, useLibrary, useRoutineIds, useShelf } from '@/data/queries';
import { ownershipLabel, todayISO, toWantPatch, type ItemPatch, type OwnershipStatus } from '@/domain/library';
import { bottlesOf, closeSparePatch, openSparePatch, placingPatch, type Placing } from '@/domain/my-shelf';
import { removeBody, usedUpCount } from '@/domain/places';
import { toAppError } from '@/lib/errors';
import { showToast } from '@/lib/toast';
import { AskSheet, type Ask } from './ask-sheet';
import { Icon } from './icons';
import { Bottle } from './shelf';

const failed = (e: unknown) => {
  showToast(toAppError(e).message);
};
const undoButton = (onPress: () => void) => ({ label: 'Undo', onPress });

const picture = (e: LibraryEntry) => <Bottle uri={e.imageUrl} own={e.ownPhoto} category={e.category} name={e.name} sub={e.variant} photoHeight={100} />;

/**
 * What you do with a product you have several of (D127): use one up, open a spare, get another
 * one, want it or not. Every page uses this, so the same tap asks the same question and has the
 * same Undo everywhere. Put `sheet` on the page.
 *
 * `onShow`: the page that shows one product follows it to the one that took its place.
 * `showing`: the one that page is on, so it stays there when another of the same is removed.
 */
export function useBottles({ onShow, showing }: { onShow?: (id: string) => void; showing?: string } = {}) {
  const queryClient = useQueryClient();
  const library = useLibrary();
  const routine = useRoutineIds();
  const { shelf } = useShelf();
  const spotsOf = useShelfSpots();
  const update = useUpdateItem();
  const leftHave = useUndoLeftHave();
  const twin = useAddTwin();
  const takeBack = useTakeBackAdd();
  const outOfHave = useTakeOutOfHave();
  const onRoutine = useRoutine();
  const remove = useRemoveWithUndo();
  const [ask, setAsk] = useState<Ask | null>(null);
  const [saving, setSaving] = useState(0);

  /** As stored now: a save moves the version on, and Undo may come much later. */
  const latest = (e: LibraryEntry) => queryClient.getQueryData<LibraryEntry[]>(keys.library)?.find((x) => x.id === e.id) ?? e;
  const save = (e: LibraryEntry, patch: ItemPatch) => update.mutateAsync({ id: e.id, version: latest(e).version, patch });
  const of = (e: LibraryEntry) => bottlesOf(queryClient.getQueryData<LibraryEntry[]>(keys.library) ?? [e], latest(e), routine);

  /** One change at a time; when it fails, the message says why. */
  const run = (work: () => Promise<unknown>) => {
    setSaving((n) => n + 1);
    return work()
      .catch(failed)
      .finally(() => setSaving((n) => n - 1));
  };

  const addToWant = (e: LibraryEntry) =>
    run(async () => {
      const said = of(e).all.filter((x) => x.repurchaseIntent === 'no');
      for (const x of said) if (x.id !== e.id) await save(x, { repurchase_intent: null });
      await save(e, { on_list: true, ...(e.repurchaseIntent === 'no' ? { repurchase_intent: null } : {}) });
      showToast(
        'Added to Want',
        undoButton(() =>
          void run(async () => {
            await save(e, { on_list: false, repurchase_intent: e.repurchaseIntent });
            for (const x of said) if (x.id !== e.id) await save(x, { repurchase_intent: 'no' });
          }),
        ),
      );
    });

  const dontBuy = (e: LibraryEntry) =>
    run(async () => {
      const listed = of(e).all.filter((x) => x.onList && x.ownershipStatus !== 'wishlist');
      for (const x of listed) if (x.id !== e.id) await save(x, { on_list: false });
      await save(e, { repurchase_intent: 'no', ...(e.onList ? { on_list: false } : {}) });
      showToast(
        'Search will remind you',
        undoButton(() =>
          void run(async () => {
            await save(e, { repurchase_intent: e.repurchaseIntent, ...(e.onList ? { on_list: true } : {}) });
            for (const x of listed) if (x.id !== e.id) await save(x, { on_list: true });
          }),
        ),
      );
    });

  /** "Change" beside Don't buy again. */
  const askBuyAgain = (e: LibraryEntry) => {
    const never = of(e).never;
    setAsk({
      entry: e,
      title: 'Buy it again?',
      choices: [
        { label: 'Add to Want', sub: 'It’s on your list to buy', icon: 'want', onPress: () => void addToWant(e) },
        never
          ? {
              label: 'Not decided yet',
              sub: 'Search stops reminding you',
              icon: 'minus',
              onPress: () =>
                void run(async () => {
                  for (const x of of(e).all) if (x.repurchaseIntent === 'no') await save(x, { repurchase_intent: null });
                }),
            }
          : { label: 'Don’t buy again', sub: 'Search will remind you', icon: 'never', onPress: () => void dontBuy(e) },
      ],
    });
  };

  const askRemove = (e: LibraryEntry) =>
    setAsk({
      entry: e,
      title: 'Remove it from your products?',
      body: removeBody(e, spotsOf(e.id).length > 0),
      choices: [{ label: 'Remove', tone: 'danger', onPress: () => removeIt(e) }],
    });
  /** Another one of the same takes its place on the page that showed it. */
  const removeIt = (e: LibraryEntry) => {
    const other = of(e).all.find((x) => x.id !== e.id);
    if (other && (!showing || showing === e.id)) onShow?.(other.id);
    remove(e);
  };

  const takeOutOfWant = (e: LibraryEntry) => {
    const { all } = of(e);
    const wish = all.find((x) => x.ownershipStatus === 'wishlist');
    // Only ever wanted: out of Want is out of your products, so it asks.
    if (wish && all.length === 1) return askRemove(wish);
    void run(async () => {
      const listed = all.filter((x) => x.onList && x.id !== wish?.id);
      for (const x of listed) await save(x, { on_list: false });
      if (wish) return removeIt(wish);
      showToast(
        'Taken out of Want',
        undoButton(() =>
          void run(async () => {
            for (const x of listed) await save(x, { on_list: true });
          }),
        ),
      );
    });
  };

  const openSpare = (spare: LibraryEntry) =>
    run(async () => {
      await save(spare, openSparePatch());
      showToast(
        'Opened today. It’s on your shelf',
        undoButton(() => void run(async () => {
          await save(spare, closeSparePatch(spare));
          showToast('Back in your spares');
        })),
      );
    });

  const usedUp = (e: LibraryEntry) => {
    const before = of(e);
    const spots = spotsOf(e.id);
    const spare = before.spares.find((x) => x.id !== e.id);
    const using = before.open.some((x) => x.id !== e.id);
    const decided = before.wanted || before.never;
    return run(async () => {
      // With this one gone, a spare nobody said is unopened would count as the one you're using.
      for (const x of before.spares) if (x.id !== e.id && x.usageStatus !== 'unopened') await save(x, { usage_status: 'unopened' });
      await save(e, { ownership_status: 'finished', usage_status: null, finished_at: todayISO() });
      const say = () =>
        showToast(
          'Marked as used up',
          undoButton(() => void run(async () => showToast(undoneMessage(await leftHave.mutateAsync({ before: e, version: latest(e).version, did: 'usedUp', spots }))))),
        );
      if (spare && !using) {
        return setAsk({
          art: (
            <View style={styles.swap}>
              <View style={styles.faded}>{picture(e)}</View>
              <Icon name="arrowRight" size={28} />
              {picture(spare)}
            </View>
          ),
          title: 'Used up. Open your spare?',
          body: spots.length ? 'It takes the same place on your shelf.' : 'It goes on your shelf.',
          choices: [
            {
              label: 'Opened today',
              tone: 'main',
              onPress: () =>
                void run(async () => {
                  await save(spare, openSparePatch());
                  if (spots.length) await onRoutine.mutateAsync({ do: 'putBack', id: spare.id, spots });
                  onShow?.(spare.id);
                  // Undo takes back both: the spare waits again, and the used-up one is back where it stood.
                  const undo = undoButton(() =>
                    void run(async () => {
                      if (spots.length) await onRoutine.mutateAsync({ do: 'takeOff', id: spare.id });
                      await save(spare, closeSparePatch(spare));
                      const back = await leftHave.mutateAsync({ before: e, version: latest(e).version, did: 'usedUp', spots });
                      onShow?.(e.id);
                      showToast(undoneMessage(back));
                    }),
                  );
                  const lastOne = before.spares.length === 1 && !decided;
                  showToast(
                    lastOne ? 'Opened today. That was your last spare' : 'Opened today. It’s on your shelf',
                    undo,
                    undefined,
                    lastOne ? { label: 'Add to Want', onPress: () => void addToWant(latest(spare)) } : undefined,
                  );
                }),
            },
          ],
          cancel: 'Not yet',
          onNone: say,
        });
      }
      if (spare || using || decided) return say();
      return setAsk({
        art: <View style={styles.faded}>{picture(e)}</View>,
        title: 'Used up. Buy it again?',
        body: 'You have no spares.',
        choices: [
          { label: 'Add to Want', tone: 'main', onPress: () => void addToWant(latest(e)) },
          { label: 'Don’t buy again', onPress: () => void dontBuy(latest(e)) },
        ],
        cancel: 'Not now',
        onNone: say,
      });
    });
  };

  /** One you just got goes in: the one you wanted, or a new one beside those you have. It leaves Want. */
  const place = (e: LibraryEntry, how: Placing) =>
    run(async () => {
      const { all } = of(e);
      const wish = all.find((x) => x.ownershipStatus === 'wishlist');
      const listed = all.filter((x) => x.onList && x.id !== wish?.id);
      let id: string;
      if (wish) {
        await save(wish, { ownership_status: 'owned', ...placingPatch(how) });
        id = wish.id;
      } else id = await twin.mutateAsync({ of: latest(e), how });
      for (const x of listed) await save(x, { on_list: false });
      showToast(
        how === 'spare' ? 'It’s in your spares' : 'Opened today. It’s on your shelf',
        undoButton(() =>
          void run(async () => {
            if (wish) await save(wish, { ownership_status: 'wishlist', usage_status: wish.usageStatus, opened_on: wish.openedOn });
            else await takeBack.mutateAsync(id);
            for (const x of listed) await save(x, { on_list: true });
            showToast(listed.length || wish ? 'Back in Want' : 'Taken back');
          }),
        ),
      );
    });
  const placings = (e: LibraryEntry, using: boolean): Ask['choices'] => [
    { label: using ? 'Keep it as a spare' : 'In your spares', sub: 'It waits in the drawer, not opened', icon: 'drawer', onPress: () => void place(e, 'spare') },
    {
      label: using ? 'I opened it too' : 'On your shelf',
      sub: using ? 'Both show on your shelf as ×2' : 'You opened it today',
      icon: 'have',
      onPress: () => void place(e, 'opened'),
    },
  ];

  const gotAnother = (e: LibraryEntry) => {
    const { open, wanted } = of(e);
    setAsk({
      entry: e,
      title: 'Another one',
      body: open.length ? 'You’re using one now. Where does this one go?' : 'Where does it go?',
      choices: [
        ...placings(e, open.length > 0),
        ...(wanted ? [] : [{ label: 'I don’t have it yet', sub: 'Add it to Want to buy again', icon: 'want' as const, onPress: () => void addToWant(e) }]),
      ],
    });
  };
  const gotIt = (e: LibraryEntry) =>
    setAsk({
      entry: e,
      title: 'Got it. Where does it go?',
      body: 'It leaves Want either way.',
      choices: placings(e, of(e).open.length > 0),
    });

  /**
   * Out of Have, because you never had it. The ones you used up before stay in Empties; another one
   * you have stays where it is. Undo brings it back.
   */
  const takeOutOfHave = (e: LibraryEntry) => {
    const spots = spotsOf(e.id);
    if (usedUpCount(e) > 0) {
      return run(async () => {
        const where = await outOfHave.mutateAsync(e);
        showToast(
          where === 'empties' ? 'Out of Have. Empties stayed as it was' : 'Out of Have, and in Archived. Empties stayed as it was',
          undoButton(() =>
            void run(async () => {
              if (where === 'archived') {
                await leftHave.mutateAsync({ before: e, version: latest(e).version, did: 'tossed', spots });
              } else {
                await save(e, { ownership_status: 'owned', usage_status: e.usageStatus, opened_on: e.openedOn, pack_expires_on: e.packExpiresOn });
                if (e.onList) await save(e, { on_list: true });
                await onRoutine.mutateAsync({ do: 'putBack', id: e.id, spots });
              }
              showToast('Back in Have');
            }),
          ),
        );
      });
    }
    const other = of(e).all.find((x) => x.id !== e.id);
    if (other) {
      return run(async () => {
        if (e.onList && !other.onList && other.ownershipStatus !== 'wishlist') await save(other, { on_list: true });
        removeIt(e);
      });
    }
    setAsk({
      entry: e,
      title: 'Not in Have any more?',
      choices: [
        { label: 'I used it up', sub: 'It goes in Empties', icon: 'empties', onPress: () => void usedUp(e) },
        {
          label: 'Move it to Want',
          sub: 'You don’t have it, but you’d like to',
          icon: 'want',
          onPress: () =>
            void run(async () => {
              await save(e, toWantPatch);
              showToast(
                'Moved to Want',
                undoButton(() =>
                  void run(async () => {
                    await save(e, { ownership_status: 'owned', usage_status: e.usageStatus, opened_on: e.openedOn, pack_expires_on: e.packExpiresOn });
                    if (e.onList) await save(e, { on_list: true });
                    await onRoutine.mutateAsync({ do: 'putBack', id: e.id, spots });
                  }),
                ),
              );
            }),
        },
        { label: 'Remove it', sub: 'It leaves your products', icon: 'trash', tone: 'danger', onPress: () => askRemove(e) },
      ],
    });
  };

  const addToRoutine = (e: LibraryEntry) =>
    run(async () => {
      await onRoutine.mutateAsync({ do: 'add', id: e.id, shelfId: shelf?.id ?? null });
      showToast('In your routine', undoButton(() => void run(() => onRoutine.mutateAsync({ do: 'takeOff', id: e.id }))));
    });
  const takeOutOfRoutine = (e: LibraryEntry) => {
    const spots = spotsOf(e.id);
    return run(async () => {
      await onRoutine.mutateAsync({ do: 'takeOff', id: e.id });
      showToast('Taken out of your routine', undoButton(() => void run(() => onRoutine.mutateAsync({ do: 'putBack', id: e.id, spots }))));
    });
  };
  const setRoutineNote = (e: LibraryEntry, note: string | null) => run(() => onRoutine.mutateAsync({ do: 'note', id: e.id, note }));

  /**
   * Added with + in Search: open straight away, a spare with one more tap, or not at all. It says
   * which one: several can be added in a row. Search closes it (by the key) when you leave.
   */
  const sayAdded = (id: string, name: string, to: OwnershipStatus = 'owned') => {
    const entry = () => queryClient.getQueryData<LibraryEntry[]>(keys.library)?.find((x) => x.id === id);
    const undo = undoButton(() => void run(() => takeBack.mutateAsync(id)));
    if (to !== 'owned') return showToast(`Added ${name} to ${ownershipLabel[to]}`, undo);
    return showToast(`Added ${name} to your shelf`, undo, undefined, {
      label: 'It’s a spare',
      onPress: () =>
        void run(async () => {
          const e = entry();
          if (!e) return;
          await save(e, placingPatch('spare'));
          showToast(`Moved ${name} to your spares`, undoButton(() => void run(() => save(e, { usage_status: e.usageStatus, opened_on: e.openedOn }))));
        }),
    });
  };

  /** The black label in Search, for a product you have one of: put it where it is. */
  const askWhere = (e: LibraryEntry) => {
    const spots = spotsOf(e.id);
    const { spares } = of(e);
    const now = e.ownershipStatus === 'wishlist' ? 'want' : spares.length ? 'spare' : 'shelf';
    const move = (patch: ItemPatch, message: string) =>
      void run(async () => {
        await save(e, patch);
        showToast(
          message,
          undoButton(() =>
            void run(async () => {
              await save(e, { ownership_status: e.ownershipStatus, usage_status: e.usageStatus, opened_on: e.openedOn, pack_expires_on: e.packExpiresOn });
              if (e.onList && e.ownershipStatus === 'owned') await save(e, { on_list: true });
              await onRoutine.mutateAsync({ do: 'putBack', id: e.id, spots });
            }),
          ),
        );
      });
    setAsk({
      entry: e,
      title: 'Where is it?',
      choices: [
        ...(now === 'shelf' ? [] : [{ label: 'On your shelf', sub: 'You opened it', icon: 'have' as const, onPress: () => move({ ownership_status: 'owned', usage_status: 'using' }, 'On your shelf') }]),
        ...(now === 'spare' ? [] : [{ label: 'In your spares', sub: 'Not opened yet', icon: 'drawer' as const, onPress: () => move({ ownership_status: 'owned', ...placingPatch('spare') }, 'In your spares') }]),
        ...(now === 'want' ? [] : [{ label: 'In Want', sub: 'You don’t have it yet', icon: 'want' as const, onPress: () => move(toWantPatch, 'Moved to Want') }]),
        { label: 'In Empties', sub: 'You used it up', icon: 'empties' as const, onPress: () => void usedUp(e) },
      ],
    });
  };

  const sheet: ReactNode = <AskSheet ask={ask} onClose={() => setAsk(null)} />;
  return {
    entries: library.data ?? [],
    routine,
    busy: saving > 0,
    sheet,
    usedUp,
    openSpare,
    gotAnother,
    gotIt,
    addToWant,
    takeOutOfWant,
    dontBuy,
    askBuyAgain,
    takeOutOfHave,
    askRemove,
    removeIt,
    sayAdded,
    askWhere,
    addToRoutine,
    takeOutOfRoutine,
    setRoutineNote,
  };
}
export type Bottling = ReturnType<typeof useBottles>;

const styles = StyleSheet.create({
  swap: { flexDirection: 'row', alignItems: 'flex-end', gap: 26 },
  faded: { opacity: 0.45 },
});
