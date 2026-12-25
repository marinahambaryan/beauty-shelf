import { useFocusEffect } from 'expo-router';
import { useCallback, useLayoutEffect, useRef } from 'react';
import { BackHandler } from 'react-native';

/** Runs `close` on Back, and says it's dealt with, so the page or the app stays open. Returns how to stop. */
export function onAndroidBack(close: () => void) {
  const back = BackHandler.addEventListener('hardwareBackPress', () => {
    close();
    return true;
  });
  return () => back.remove();
}

/**
 * Android's Back closes what's open on this page (editing, a menu, a later step) before it leaves
 * the page. Only while `open`, and only for the page in front. Sheets close themselves, and iPhone
 * has no such button.
 */
export function useAndroidBack(open: boolean, close: () => void) {
  const latest = useRef(close);
  useLayoutEffect(() => {
    latest.current = close;
  });
  useFocusEffect(
    useCallback(() => {
      if (!open || process.env.EXPO_OS !== 'android') return undefined;
      return onAndroidBack(() => latest.current());
    }, [open]),
  );
}
