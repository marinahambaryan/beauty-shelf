import { Text as NativeText, type TextProps } from 'react-native';

/** Reading text grows with the phone's text size up to this. Past it, words break mid-letter and buttons don't fit. */
export const TEXT_GROWS = 1.6;
/** Where the room is fixed: tabs, notes over the shelf, pills and stickers. */
export const TEXT_GROWS_LITTLE = 1.2;

/** The app's Text: React Native's, with a limit on how large the phone's text size makes it. */
export function Text({ maxFontSizeMultiplier = TEXT_GROWS, ...props }: TextProps & { ref?: React.ComponentProps<typeof NativeText>['ref'] }) {
  return <NativeText maxFontSizeMultiplier={maxFontSizeMultiplier} {...props} />;
}
