import { Image } from 'expo-image';
import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { Icon } from '@/components/icons';
import { Bottle } from '@/components/shelf';
import { Button, Notice, Screen, TextAction, TopBar } from '@/components/ui';
import type { CatalogSearchResult } from '@/data/catalog';
import { searchCatalogueFor } from '@/data/find-existing';
import type { LibraryEntry } from '@/data/library';
import { useLibrary } from '@/data/queries';
import { packReadMessage, readPack, type PackRead } from '@/data/read-pack';
import { findSame } from '@/domain/duplicates';
import { categoryLabel, ownershipLabel } from '@/domain/library';
import { toAppError } from '@/lib/errors';
import { goBack } from '@/lib/navigation';
import { pickPhoto } from '@/lib/photo-picker';
import { requireSupabase } from '@/lib/supabase';
import { colors, fonts, radius, space, text } from '@/theme/tokens';

type State =
  | { phase: 'start'; error?: string }
  | { phase: 'reading'; uri: string }
  | { phase: 'done'; uri: string; read: PackRead | null; results: CatalogSearchResult[]; error: string | null };

/**
 * Add with a photo (D69, D75; canvas "One way to add"): the camera opens straight away; we read the
 * pack, look for it in your library and the catalogue ("Is it one of these?"), and if it isn't there, the New product form
 * opens filled in with your photo. Opened from the camera in Search and from + on Profile.
 */
export default function SearchByPhotoScreen() {
  const [state, setState] = useState<State>({ phase: 'start' });
  const library = useLibrary();
  const entries = useMemo(() => library.data ?? [], [library.data]);

  const take = async (source: 'camera' | 'library') => {
    try {
      const photo = await pickPhoto(source);
      if (!photo) return;
      setState({ phase: 'reading', uri: photo.uri });
      const result = await readPack(requireSupabase(), photo.uri);
      const read = result.ok ? result.read : null;
      const results = read && (read.brand || read.name) ? await searchCatalogueFor(requireSupabase(), read) : [];
      setState({ phase: 'done', uri: photo.uri, read, results, error: result.ok ? null : packReadMessage(result.reason) });
    } catch (e) {
      setState({ phase: 'start', error: toAppError(e).message });
    }
  };

  // The camera opens as soon as the page does; cancel it and you can choose a photo instead.
  const opened = useRef(false);
  useEffect(() => {
    if (opened.current) return;
    opened.current = true;
    void take('camera');
  });

  const done = state.phase === 'done' ? state : null;
  const read = done?.read ?? null;
  const readName = [read?.brand, read?.name].filter(Boolean).join(' ');
  // Yours already: one you added yourself with the same brand and name, or a catalogue product in your library.
  const mine: LibraryEntry | null = useMemo(() => {
    if (!read?.brand || !read.name) return null;
    return findSame(entries, { brand: read.brand, name: read.name });
  }, [entries, read]);
  const inLibrary = useMemo(() => {
    const m = new Map<string, LibraryEntry>();
    for (const e of entries) if (e.productId && !m.has(e.productId)) m.set(e.productId, e);
    return m;
  }, [entries]);
  const results = (done?.results ?? []).filter((r) => r.productId !== mine?.productId);

  const addMine = () => {
    if (!done) return;
    router.replace({
      pathname: '/add/manual',
      params: {
        from: 'photo',
        photo: done.uri,
        checked: '1',
        ...(read?.brand ? { brand: read.brand } : {}),
        ...(read?.name ? { name: read.name } : {}),
        ...(read?.variant ? { variant: read.variant } : {}),
        ...(read?.category ? { category: read.category } : {}),
      },
    });
  };
  const openEntry = (id: string) => router.push({ pathname: '/item/[id]', params: { id } });
  const openProduct = (productId: string) => {
    const have = inLibrary.get(productId);
    if (have) openEntry(have.id);
    else router.push({ pathname: '/add/[productId]', params: { productId } });
  };

  return (
    <Screen bottomInset>
      <TopBar onBack={() => goBack('/search')} icon="close" backLabel="Close" title="Add with a photo" titleAlign="left" />

      {state.phase === 'start' ? (
        <View style={styles.start}>
          <Text style={styles.lead}>Take a photo of the front of the pack. We read the name and look for it.</Text>
          {state.error ? <Notice>{state.error}</Notice> : null}
          <Button label="Take a photo" onPress={() => void take('camera')} />
          <Button label="Choose from your photos" variant="secondary" onPress={() => void take('library')} />
          <View style={styles.center}>
            <TextAction label="No photo? Type it in" onPress={() => router.replace('/add/manual')} />
          </View>
        </View>
      ) : (
        <View style={styles.photoRow}>
          <Image source={{ uri: state.uri }} style={styles.photo} contentFit="cover" accessibilityLabel="Your photo" />
          <View style={styles.flex} accessibilityLiveRegion="polite">
            {state.phase === 'reading' ? (
              <View style={styles.readRow}>
                <ActivityIndicator size="small" color={colors.ink} />
                <Text style={styles.soft}>Reading the pack…</Text>
              </View>
            ) : readName ? (
              <>
                <Text style={styles.kicker}>WE READ</Text>
                <Text style={styles.readName}>{readName}</Text>
                {read?.variant || read?.category ? (
                  <Text style={styles.soft}>{[read.variant, read.category ? categoryLabel[read.category] : null].filter(Boolean).join(' · ')}</Text>
                ) : null}
              </>
            ) : (
              <Text style={styles.soft}>{done?.error ?? 'We couldn’t read the name on this photo.'}</Text>
            )}
            {done ? <TextAction label="Try another photo" onPress={() => void take('camera')} /> : null}
          </View>
        </View>
      )}

      {done && (mine || results.length) ? (
        <Text style={[styles.title, styles.question]} accessibilityRole="header">
          Is it one of these?
        </Text>
      ) : null}

      {done && mine ? (
        <View style={styles.section}>
          <Text style={styles.kicker}>ALREADY YOURS</Text>
          <ResultRow
            entryOrProduct={{ brand: mine.brand, name: mine.name, uri: mine.imageUrl, own: mine.ownPhoto, category: mine.category }}
            where={mine.archivedAt ? 'Archived' : ownershipLabel[mine.ownershipStatus]}
            onPress={() => openEntry(mine.id)}
          />
        </View>
      ) : null}

      {done && results.length ? (
        <View style={styles.section}>
          <Text style={styles.kicker}>IN THE CATALOGUE</Text>
          {results.map((r) => {
            const have = inLibrary.get(r.productId);
            return (
              <ResultRow
                key={r.productId}
                entryOrProduct={{ brand: r.brand, name: r.name, uri: r.imageUrl, own: false, category: r.category }}
                where={have ? (have.archivedAt ? 'Archived' : ownershipLabel[have.ownershipStatus]) : null}
                onPress={() => openProduct(r.productId)}
              />
            );
          })}
        </View>
      ) : null}

      {done ? (
        <View style={styles.section}>
          {mine || results.length ? null : (
            <Text style={styles.title}>{readName ? 'Not in Beauty Shelf yet' : 'Add it as new'}</Text>
          )}
          <Button
            label={mine || results.length ? 'None of these · add it as new' : 'Add it as new'}
            variant={mine || results.length ? 'secondary' : 'primary'}
            onPress={addMine}
          />
          <Text style={[styles.soft, styles.centerText]}>
            {readName ? 'The form opens filled in from your photo.' : 'Your photo comes with you. Type the brand and name.'}
          </Text>
          <TextAction label="Paste a link instead" onPress={() => router.replace('/add/link')} />
        </View>
      ) : null}
    </Screen>
  );
}

function ResultRow({
  entryOrProduct: p,
  where,
  onPress,
}: {
  entryOrProduct: { brand: string; name: string; uri: string | null; own: boolean; category: CatalogSearchResult['category'] };
  where: string | null;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={[p.brand, p.name, where ? `in your library, ${where}` : null].filter(Boolean).join(', ')}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={styles.thumb}>
        <Bottle uri={p.uri} own={p.own} category={p.category} name={p.name} scale={0.5} photoHeight={52} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.soft} numberOfLines={1}>
          {p.brand}
        </Text>
        <Text style={styles.rowName} numberOfLines={2}>
          {p.name}
        </Text>
        {where ? <Text style={styles.soft}>{`In ${where}`}</Text> : null}
      </View>
      <Icon name="chevronRight" size={16} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  start: { gap: space.md, paddingTop: space.lg },
  lead: { ...text.body, color: colors.inkSoft },
  photoRow: { flexDirection: 'row', gap: space.lg, alignItems: 'flex-start', paddingTop: space.sm },
  photo: { width: 96, height: 120, borderRadius: radius.md, backgroundColor: colors.tile },
  flex: { flex: 1, gap: 2 },
  readRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 44 },
  kicker: { ...text.caption, fontFamily: fonts.semibold, letterSpacing: 1, color: colors.inkSoft },
  readName: { ...text.strong, color: colors.ink },
  soft: { ...text.caption, color: colors.inkSoft },
  title: { ...text.subheading, color: colors.ink },
  question: { paddingTop: space.lg },
  center: { alignItems: 'center' },
  centerText: { textAlign: 'center' },
  section: { gap: space.sm, paddingTop: space.lg },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, minHeight: 72, paddingVertical: space.sm, borderBottomWidth: 1, borderColor: colors.rule },
  thumb: { width: 52, height: 64, borderRadius: radius.md, backgroundColor: colors.tile, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: space.xs },
  rowName: { ...text.strong, color: colors.ink },
  pressed: { opacity: 0.55 },
});
