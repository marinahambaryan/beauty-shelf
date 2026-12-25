import { router, type Href } from 'expo-router';

import { MenuRow } from './menu-row';
import { Sheet } from './sheet';

/**
 * Profile's one menu (D61): Diary, Archived and Settings in a sheet, instead of separate icons in
 * the header.
 */
export function ProfileMenu({
  visible,
  onClose,
  archivedCount,
}: {
  visible: boolean;
  onClose: () => void;
  archivedCount: number;
}) {
  return (
    <Sheet visible={visible} onClose={onClose}>
      {(close) => {
        // The sheet slides away first, then the page opens.
        const go = (href: Href) => close(() => router.push(href));
        return (
          <>
            <MenuRow icon="clock" title="Diary" sub="Everything you did, newest first" onPress={() => go('/diary')} />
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
