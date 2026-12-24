import { router, type Href } from 'expo-router';

import { MenuRow } from './menu-row';
import { Sheet } from './sheet';

/**
 * Profile's one menu (D61): Diary, Archived and Settings in a sheet, instead of separate icons in
 * the header. The Diary row says how much is new since you last opened it.
 */
export function ProfileMenu({
  visible,
  onClose,
  diaryNew,
  archivedCount,
}: {
  visible: boolean;
  onClose: () => void;
  /** Events since you last opened the Diary; null when you never have (shows "New"). */
  diaryNew: number | null;
  archivedCount: number;
}) {
  const badge = diaryNew === null ? 'New' : diaryNew > 0 ? `${diaryNew} new` : null;
  return (
    <Sheet visible={visible} onClose={onClose}>
      {(close) => {
        // The sheet slides away first, then the page opens.
        const go = (href: Href) => close(() => router.push(href));
        return (
          <>
            <MenuRow icon="clock" title="Diary" sub="Everything you did, newest first" badge={badge} onPress={() => go('/diary')} />
            <MenuRow
              icon="archive"
              title="Archived"
              sub={archivedCount ? `${archivedCount} ${archivedCount === 1 ? 'product' : 'products'}` : 'Nothing archived'}
              onPress={() => go('/archived')}
            />
            <MenuRow icon="sliders" title="Settings" sub="Your account and the app" onPress={() => go('/settings')} last />
          </>
        );
      }}
    </Sheet>
  );
}
