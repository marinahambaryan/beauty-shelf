import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode, type Ref } from 'react';
import { AccessibilityInfo, ActivityIndicator, Animated, Dimensions, Easing, Platform, Pressable, ScrollView, StyleSheet, TextInput, View, type ScrollViewInstance, type ScrollViewProps, type StyleProp, type TextInputInstance, type TextInputProps, type TextProps, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { caretShare } from '@/domain/caret';
import { useOnline } from '@/lib/connectivity';
import { useReduceMotion } from '@/lib/reduce-motion';
import { useKeyboardHeight } from '@/lib/use-keyboard-height';
import { colors, fonts, radius, space, tabBarClearance, text, touchTarget, type } from '@/theme/tokens';
import { Icon, type IconName } from './icons';
import { Text, TEXT_GROWS, TEXT_GROWS_LITTLE } from './text';

// ---------------------------------------------------------------------------
// Typography
// ---------------------------------------------------------------------------
type Variant = keyof typeof type;

export function AppText({ variant = 'body', style, ...rest }: TextProps & { variant?: Variant }) {
  const role = variant === 'display' || variant === 'title' || variant === 'heading' ? 'header' : undefined;
  return <Text accessibilityRole={role} style={[type[variant], style]} {...rest} />;
}

// ---------------------------------------------------------------------------
// Page furniture
// ---------------------------------------------------------------------------
/**
 * A scrolling page. There is no navigation bar: each page draws its own title, so the
 * page owns the top safe area. Tab pages leave room for the floating tab bar.
 */
/** Room kept between a focused field (and its hint or error) and the top of the keyboard. */
const KEYBOARD_GAP = 72;
/** A field taller than this is scrolled to its cursor; a shorter one is shown whole. */
const TALL_FIELD = 160;
/** `caret` says how far down the field the cursor is (0–1), for a long text. */
type Reveal = (caret?: () => number) => void;
const RevealContext = createContext<Reveal | null>(null);

/**
 * For an input that isn't a TextField: call it from onFocus, and the page scrolls the focused
 * field up above the keyboard. TextField does this by itself.
 */
export function useRevealFocused() {
  return useContext(RevealContext);
}

export function Screen({
  children,
  contentStyle,
  bottomInset = false,
  card = false,
  topStrip = !card,
  revealFields = true,
  keyboardBar = 0,
  ref,
  onScroll,
  ...rest
}: ScrollViewProps & {
  ref?: Ref<ScrollViewInstance>;
  children: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  /** Pages pushed over the tabs (no tab bar below) only clear the home indicator. */
  bottomInset?: boolean;
  /** Opened with presentation: 'modal'. On iPhone the card already starts below the status bar. */
  card?: boolean;
  /** The page color behind the clock and battery, so scrolled text doesn't run under them. Off where a photo or header is at the top. */
  topStrip?: boolean;
  /**
   * Scroll a focused field above the keyboard. Off for a page whose field lives outside the
   * scroll area and moves with the keyboard itself (Search's bar), so the page stays put.
   */
  revealFields?: boolean;
  /** Height of a bar the page draws just above the keyboard: a focused field stays clear of it too. */
  keyboardBar?: number;
}) {
  const insets = useSafeAreaInsets();
  // Fields stay above the keyboard: the page gets room to scroll past it, and the focused field
  // scrolls up when the keyboard opens or another field is focused while it's open.
  const keyboard = useKeyboardHeight();
  const scroller = useRef<ScrollViewInstance | null>(null);
  const offset = useRef(0);
  const keyboardRef = useRef(0);
  useEffect(() => {
    keyboardRef.current = keyboard && keyboard + keyboardBar;
  }, [keyboard, keyboardBar]);
  // On iPhone a card starts below the status bar, and places in it are measured from its own top.
  const cardTop = card && Platform.OS === 'ios' ? insets.top : 0;
  // Kept for when the keyboard opens, after the field was focused.
  const caretAt = useRef<(() => number) | undefined>(undefined);
  const show = useCallback(() => {
    // After the keyboard and the page have moved.
    setTimeout(() => {
      const height = keyboardRef.current;
      // No keyboard (web, a hardware keyboard): nothing to scroll for. TextInput.State isn't on web.
      if (!height || !scroller.current) return;
      const input = TextInput.State?.currentlyFocusedInput?.();
      if (!input) return;
      input.measureInWindow((_x, y, _w, h) => {
        const visibleBottom = Dimensions.get('window').height - height;
        const down = h > TALL_FIELD ? h * (caretAt.current?.() ?? 1) : h;
        const over = cardTop + y + down + KEYBOARD_GAP - visibleBottom;
        if (over > 0) scroller.current?.scrollTo({ y: offset.current + over, animated: true });
      });
    }, Platform.OS === 'ios' ? 80 : 120);
  }, [cardTop]);
  const reveal = useCallback<Reveal>(
    (caret) => {
      caretAt.current = caret;
      show();
    },
    [show],
  );
  useEffect(() => {
    if (keyboard && revealFields) show();
  }, [keyboard, keyboardBar, show, revealFields]);
  const setRef = (node: ScrollViewInstance | null) => {
    scroller.current = node;
    if (typeof ref === 'function') ref(node);
    else if (ref) (ref as { current: ScrollViewInstance | null }).current = node;
  };
  const basePad = bottomInset ? insets.bottom + space.xxxl : tabBarClearance + insets.bottom;
  return (
    <RevealContext.Provider value={revealFields ? reveal : null}>
      <ScrollView
        ref={setRef}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        // iOS moves the scroll area's bottom up with the keyboard; Android gets the room as padding below.
        automaticallyAdjustKeyboardInsets={revealFields}
        scrollEventThrottle={16}
        onScroll={(e) => {
          offset.current = e.nativeEvent.contentOffset.y;
          onScroll?.(e);
        }}
        style={styles.screen}
        contentContainerStyle={[
          styles.screenContent,
          { paddingTop: (card && Platform.OS === 'ios' ? 0 : insets.top) + space.xl },
          { paddingBottom: basePad },
          contentStyle,
          Platform.OS === 'android' && keyboard ? { paddingBottom: Math.max(basePad, keyboard + keyboardBar + space.xl) } : null,
        ]}
        {...rest}
      >
        {children}
      </ScrollView>
      {topStrip ? <TopStrip /> : null}
    </RevealContext.Provider>
  );
}

/** The page color behind the clock and battery, over whatever scrolls. */
export function TopStrip() {
  const insets = useSafeAreaInsets();
  return <View pointerEvents="none" style={[styles.topStrip, { height: insets.top }]} />;
}

/** A round icon button: grey by default ("tile"), plain, white over images, or black when active. */
export function IconButton({
  icon,
  onPress,
  accessibilityLabel,
  tone = 'tile',
  size = 44,
  iconSize = 22,
  disabled = false,
  selected,
  busy = false,
}: {
  icon: IconName;
  onPress: () => void;
  accessibilityLabel: string;
  tone?: 'tile' | 'plain' | 'white' | 'ink';
  size?: number;
  iconSize?: number;
  disabled?: boolean;
  selected?: boolean;
  /** Something it opened is still being saved: a spinner in place of the icon. */
  busy?: boolean;
}) {
  const bg = tone === 'tile' ? colors.tile : tone === 'white' ? colors.ground : tone === 'ink' ? colors.ink : 'transparent';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: disabled || busy, selected, busy }}
      hitSlop={size < touchTarget ? (touchTarget - size) / 2 : 0}
      style={({ pressed }) => [
        { width: size, height: size, borderRadius: size / 2, backgroundColor: bg },
        styles.iconButton,
        tone === 'white' && styles.raised,
        pressed && styles.pressed,
        disabled && styles.inactive,
      ]}
    >
      {busy ? <ActivityIndicator color={tone === 'ink' ? colors.ground : colors.ink} /> : <Icon name={icon} size={iconSize} color={tone === 'ink' ? colors.ground : colors.ink} strokeWidth={2} />}
    </Pressable>
  );
}

/**
 * The bar at the top of pages pushed over the tabs: a round back (or close) button,
 * an optional centered title, and an optional action on the right.
 */
export function TopBar({
  onBack,
  backLabel = 'Back',
  icon = 'back',
  title,
  right,
  titleAlign = 'center',
}: {
  onBack: () => void;
  backLabel?: string;
  icon?: 'back' | 'close';
  title?: string;
  right?: ReactNode;
  /** 'left' puts the title next to the back button, as on Add it yourself. */
  titleAlign?: 'center' | 'left';
}) {
  return (
    <View style={styles.topBar}>
      <IconButton icon={icon} onPress={onBack} accessibilityLabel={backLabel} tone="plain" />
      {title ? (
        <AppText variant="section" style={[styles.topBarTitle, titleAlign === 'left' && styles.topBarTitleLeft]} accessibilityRole="header" numberOfLines={1}>
          {title}
        </AppText>
      ) : (
        <View style={styles.flex} />
      )}
      <View style={styles.topBarRight}>{right}</View>
    </View>
  );
}

/** A small text action: "Today", "Remove photo". */
export function TextAction({
  label,
  onPress,
  accessibilityLabel,
  tone = 'default',
  disabled = false,
}: {
  label: string;
  onPress: () => void;
  accessibilityLabel?: string;
  tone?: 'default' | 'danger';
  disabled?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      hitSlop={space.xs}
      style={({ pressed }) => [styles.textAction, pressed && styles.pressed, disabled && styles.inactive]}
    >
      <Text style={[styles.textActionLabel, tone === 'danger' && styles.danger]}>{label}</Text>
    </Pressable>
  );
}

/** The outlined pill that sits beside a title: "New". */
export function PillAction({ label, onPress, accessibilityLabel }: { label: string; onPress: () => void; accessibilityLabel?: string }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      hitSlop={(touchTarget - 40) / 2}
      style={({ pressed }) => [styles.pill, pressed && styles.pressed]}
    >
      <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.pillLabel}>{label}</Text>
    </Pressable>
  );
}

/** The oversized page title, with an optional action on the right. */
export function PageTitle({ children, action, variant = 'display' }: { children: string; action?: ReactNode; variant?: 'display' | 'title' }) {
  return (
    <View style={styles.pageTitle}>
      <AppText variant={variant} style={styles.flex}>
        {children}
      </AppText>
      {action}
    </View>
  );
}

/** A titled block. */
export function Section({ label, right, footer, children }: { label?: string; right?: ReactNode; footer?: string; children: ReactNode }) {
  return (
    <View style={styles.section}>
      {label ? (
        <View style={styles.sectionHead}>
          <AppText variant="section" accessibilityRole="header">
            {label}
          </AppText>
          {typeof right === 'string' ? <AppText variant="bodySoft">{right}</AppText> : right}
        </View>
      ) : null}
      {children}
      {footer ? <AppText variant="bodySoft">{footer}</AppText> : null}
    </View>
  );
}

/** A plain row: title on the left, detail on the right, a chevron when it opens something. */
export function Row({
  title,
  detail,
  tone = 'default',
  onPress,
  accessibilityLabel,
  chevron = true,
}: {
  title: string;
  detail?: string;
  tone?: 'default' | 'danger';
  onPress?: () => void;
  accessibilityLabel?: string;
  chevron?: boolean;
}) {
  const label = accessibilityLabel ?? [title, detail].filter(Boolean).join(', ');
  const content = (
    <>
      <AppText variant="label" style={[styles.flex, tone === 'danger' && styles.danger]} numberOfLines={2}>
        {title}
      </AppText>
      {detail ? (
        <AppText variant="bodySoft" numberOfLines={1}>
          {detail}
        </AppText>
      ) : null}
      {onPress && chevron && tone !== 'danger' ? <Icon name="chevronRight" size={18} strokeWidth={2} /> : null}
    </>
  );
  if (!onPress) {
    return (
      <View style={styles.row} accessible accessibilityLabel={label}>
        {content}
      </View>
    );
  }
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
      {content}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Controls
// ---------------------------------------------------------------------------
type ButtonVariant = 'primary' | 'secondary' | 'plain' | 'danger';

/** Pill buttons: solid black, outlined, plain text, or red for destructive actions. */
export function Button({
  label,
  onPress,
  variant = 'primary',
  loading = false,
  disabled = false,
  accessibilityLabel,
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  variant?: ButtonVariant;
  loading?: boolean;
  disabled?: boolean;
  /** When the words alone don't say which one, in a list of the same button. */
  accessibilityLabel?: string;
  accessibilityHint?: string;
}) {
  const inactive = disabled || loading;
  const v = buttonVariants[variant];
  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: v.bg, borderColor: v.border },
        variant === 'plain' && styles.buttonPlain,
        pressed && !inactive && styles.pressed,
        inactive && styles.inactive,
      ]}
    >
      {loading ? <ActivityIndicator color={v.fg} /> : <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={[styles.buttonLabel, { color: v.fg }]}>{label}</Text>}
    </Pressable>
  );
}

const buttonVariants: Record<ButtonVariant, { bg: string; fg: string; border: string }> = {
  primary: { bg: colors.ink, fg: colors.ground, border: colors.ink },
  secondary: { bg: 'transparent', fg: colors.ink, border: colors.ink },
  plain: { bg: 'transparent', fg: colors.ink, border: 'transparent' },
  danger: { bg: colors.danger, fg: colors.ground, border: colors.danger },
};

/**
 * Reads a message out when it appears. iPhones only: there accessibilityLiveRegion does
 * nothing, while on Android it already does this.
 */
export function useAnnounce(message: ReactNode) {
  const words = typeof message === 'string' ? message : null;
  useEffect(() => {
    if (words && Platform.OS === 'ios') AccessibilityInfo.announceForAccessibility(words);
  }, [words]);
}

/**
 * An outlined field whose label sits inside it like a placeholder, then floats up onto
 * the border while the field is focused or filled (D53). The real `placeholder` (a format
 * hint such as "YYYY-MM-DD") only shows once the label has moved out of the way.
 */
export function TextField({
  label,
  error,
  hint,
  style,
  trailing,
  leading,
  hideLabel = false,
  placeholder,
  onFocus,
  onBlur,
  onSelectionChange,
  onContentSizeChange,
  ...rest
}: TextInputProps & {
  ref?: Ref<TextInputInstance>;
  label: string;
  error?: string;
  hint?: string;
  trailing?: ReactNode;
  leading?: ReactNode;
  /** No visible label; use `placeholder` instead. The label is still read by screen readers. */
  hideLabel?: boolean;
}) {
  const [focused, setFocused] = useState(false);
  useAnnounce(error);
  const reveal = useRevealFocused();
  // A long text grows down behind the keyboard while it's written: the page follows the cursor.
  const value = useRef('');
  useEffect(() => {
    value.current = `${rest.value ?? rest.defaultValue ?? ''}`;
  });
  const caret = useRef(Infinity);
  const caretDown = () => caretShare(value.current, caret.current);
  const filled = `${rest.value ?? rest.defaultValue ?? ''}`.length > 0;
  const up = focused || filled;
  const reduceMotion = useReduceMotion();
  const [lift] = useState(() => new Animated.Value(up ? 1 : 0));

  useEffect(() => {
    Animated.timing(lift, {
      toValue: up ? 1 : 0,
      duration: reduceMotion ? 0 : 160,
      easing: Easing.out(Easing.quad),
      useNativeDriver: false,
    }).start();
  }, [up, lift, reduceMotion]);

  const inside = space.lg + (leading ? LEADING : 0);
  const floating = hideLabel ? null : (
    <Animated.Text
      maxFontSizeMultiplier={TEXT_GROWS_LITTLE}
      accessible={false}
      pointerEvents="none"
      numberOfLines={1}
      style={[
        styles.floatLabel,
        {
          top: lift.interpolate({ inputRange: [0, 1], outputRange: [LABEL_INSIDE, LABEL_ON_BORDER] }),
          left: lift.interpolate({ inputRange: [0, 1], outputRange: [inside, space.md] }),
          fontSize: lift.interpolate({ inputRange: [0, 1], outputRange: [16, 12] }),
          paddingHorizontal: lift.interpolate({ inputRange: [0, 1], outputRange: [0, space.xs] }),
          color: error ? colors.danger : focused ? colors.ink : colors.inkMuted,
        },
      ]}
    >
      {label}
    </Animated.Text>
  );

  return (
    <View style={[styles.field, !hideLabel && styles.fieldFloating]}>
      <View
        style={[
          styles.inputBox,
          rest.multiline && styles.inputBoxMultiline,
          focused && styles.inputBoxFocused,
          error ? styles.inputBoxError : null,
        ]}
      >
        {leading}
        <TextInput
          maxFontSizeMultiplier={TEXT_GROWS}
          accessibilityLabel={label}
          accessibilityHint={error ?? hint}
          placeholder={hideLabel || up ? placeholder : undefined}
          placeholderTextColor={colors.inkMuted}
          selectionColor={colors.ink}
          // Names aren't words to check: iOS offered "Mana" for Mané, right over the button below.
          // React Native's docs say this follows autoCorrect; on iOS it doesn't.
          spellCheck={rest.autoCorrect}
          onFocus={(e) => {
            setFocused(true);
            reveal?.(caretDown);
            onFocus?.(e);
          }}
          onSelectionChange={(e) => {
            caret.current = e.nativeEvent.selection.end;
            onSelectionChange?.(e);
          }}
          onContentSizeChange={(e) => {
            if (focused && rest.multiline) reveal?.(caretDown);
            onContentSizeChange?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          style={[styles.input, rest.multiline && styles.inputMultiline, webNoOutline, style]}
          {...rest}
        />
        {trailing}
        {floating}
      </View>
      {error ? (
        <AppText variant="bodySoft" style={styles.danger} accessibilityLiveRegion="polite" selectable>
          {error}
        </AppText>
      ) : hint ? (
        <AppText variant="bodySoft">{hint}</AppText>
      ) : null}
    </View>
  );
}

/** Where the floating label sits: centred in the empty field, or across the top border. */
const LABEL_INSIDE = 14;
const LABEL_ON_BORDER = -9;
/** Room taken by a leading icon (16pt icon + the row gap). */
const LEADING = 16 + space.md;

/** The search bar: magnifier, input, a clear button while there is text, and an optional action. */
export function SearchField({
  value,
  onChangeText,
  label,
  placeholder,
  trailing,
  autoFocus,
  onSubmitEditing,
}: {
  value: string;
  onChangeText: (v: string) => void;
  label: string;
  placeholder: string;
  trailing?: ReactNode;
  autoFocus?: boolean;
  onSubmitEditing?: () => void;
}) {
  return (
    <TextField
      label={label}
      hideLabel
      placeholder={placeholder}
      value={value}
      onChangeText={onChangeText}
      autoFocus={autoFocus}
      autoCorrect={false}
      autoCapitalize="none"
      returnKeyType="search"
      onSubmitEditing={onSubmitEditing}
      leading={<Icon name="search" size={21} strokeWidth={1.9} />}
      trailing={
        value ? (
          <Pressable
            onPress={() => onChangeText('')}
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            hitSlop={10}
            style={({ pressed }) => [styles.clear, pressed && styles.pressed]}
          >
            <Icon name="close" size={12} color={colors.ground} strokeWidth={3} />
          </Pressable>
        ) : (
          trailing
        )
      }
    />
  );
}

/** Password field with a Show / Hide switch. */
export function PasswordField(
  props: Omit<TextInputProps, 'secureTextEntry'> & { ref?: Ref<TextInputInstance>; label: string; error?: string; hint?: string },
) {
  const [visible, setVisible] = useState(false);
  return (
    <TextField
      {...props}
      secureTextEntry={!visible}
      autoCapitalize="none"
      autoCorrect={false}
      trailing={
        <Pressable
          onPress={() => setVisible((v) => !v)}
          accessibilityRole="button"
          accessibilityLabel={visible ? 'Hide password' : 'Show password'}
          hitSlop={space.sm}
          style={({ pressed }) => [styles.showButton, pressed && styles.pressed]}
        >
          <Text style={styles.textActionLabel}>{visible ? 'Hide' : 'Show'}</Text>
        </Pressable>
      }
    />
  );
}

/** Inline message for form-level errors and confirmations. */
export function Notice({ tone = 'error', children }: { tone?: 'error' | 'info'; children: ReactNode }) {
  useAnnounce(children);
  return (
    <View
      accessibilityRole="alert"
      accessibilityLiveRegion="polite"
      style={[styles.notice, { backgroundColor: tone === 'error' ? colors.dangerWash : colors.tile }]}
    >
      <AppText variant="body" style={tone === 'error' ? styles.danger : null} selectable>
        {children}
      </AppText>
    </View>
  );
}

/** Pill chips: the selected one is black. With `onClear`, tapping it again clears the choice. */
export function Chips<T extends string>({
  options,
  value,
  onChange,
  onClear,
  accessibilityLabel,
  scroll = false,
}: {
  /** An optional line icon in front of the label, e.g. the category chips (D51). */
  options: readonly { value: T; label: string; icon?: IconName }[];
  value: T | null;
  onChange: (v: T) => void;
  onClear?: () => void;
  accessibilityLabel?: string;
  scroll?: boolean;
}) {
  const chips = options.map((o) => {
    const selected = o.value === value;
    return (
      <Pressable
        key={o.value}
        onPress={() => (selected && onClear ? onClear() : onChange(o.value))}
        accessibilityRole={onClear ? 'radio' : 'tab'}
        accessibilityState={onClear ? { checked: selected } : { selected }}
        accessibilityLabel={o.label}
        accessibilityHint={selected && onClear ? 'Tap again to clear' : undefined}
        hitSlop={{ top: 4, bottom: 4 }}
        style={({ pressed }) => [styles.chip, o.icon && styles.chipWithIcon, selected && styles.chipSelected, pressed && styles.pressed]}
      >
        {o.icon ? <Icon name={o.icon} size={18} strokeWidth={1.8} color={selected ? colors.ground : colors.ink} /> : null}
        <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={[styles.chipLabel, selected && styles.chipLabelSelected]} numberOfLines={1}>
          {o.label}
        </Text>
      </Pressable>
    );
  });
  const role = onClear ? 'radiogroup' : 'tablist';
  if (scroll) {
    return (
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        // Scrolls to the screen's edges, past the page's side margins.
        style={styles.chipsScroll}
        contentContainerStyle={[styles.chips, styles.chipsInset]}
        accessibilityRole={role}
        accessibilityLabel={accessibilityLabel}
      >
        {chips}
      </ScrollView>
    );
  }
  return (
    <View style={[styles.chips, styles.wrap]} accessibilityRole={role} accessibilityLabel={accessibilityLabel}>
      {chips}
    </View>
  );
}

/** One choice of a few, as a single pill with the current one filled black: "Want | Have | Empties". */
export function Segmented<T extends string>({
  options,
  value,
  onChange,
  accessibilityLabel,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  accessibilityLabel?: string;
}) {
  return (
    <View style={styles.segmented} accessibilityRole="radiogroup" accessibilityLabel={accessibilityLabel}>
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="radio"
            accessibilityState={{ checked: selected }}
            accessibilityLabel={o.label}
            style={({ pressed }) => [styles.segment, selected && styles.chipSelected, pressed && styles.pressed]}
          >
            <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={[styles.segmentLabel, selected && styles.segmentLabelSelected]} numberOfLines={1}>
              {o.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** Centered word tabs with an underline under the current one: "Products   Collections". */
export function UnderlineTabs<T extends string>({
  options,
  value,
  onChange,
}: {
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.underlineTabs} accessibilityRole="tablist">
      {options.map((o) => {
        const selected = o.value === value;
        return (
          <Pressable
            key={o.value}
            onPress={() => onChange(o.value)}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={[styles.underlineTab, selected && styles.underlineTabSelected]}
          >
            <Text maxFontSizeMultiplier={TEXT_GROWS_LITTLE} style={styles.underlineTabLabel}>{o.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Loading / error / empty states
// ---------------------------------------------------------------------------
/** `closes`: the page closes itself without a connection, and says so then (D124). */
export function LoadingState({ label = 'Loading', closes = false }: { label?: string; closes?: boolean }) {
  const online = useOnline();
  // Offline with nothing saved yet: say so instead of spinning (D39).
  if (!online && !closes) {
    return (
      <View style={styles.state} accessibilityRole="text">
        <AppText variant="section">You’re offline</AppText>
        <AppText variant="bodySoft">This shows up once you’re connected again.</AppText>
      </View>
    );
  }
  return (
    <View style={styles.state} accessibilityLabel={label} accessible>
      <ActivityIndicator color={colors.inkSoft} />
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={styles.state}>
      <AppText variant="section">This didn’t load</AppText>
      <AppText variant="bodySoft" selectable>
        {message}
      </AppText>
      {onRetry ? <Button label="Try again" variant="secondary" onPress={onRetry} /> : null}
    </View>
  );
}

export function EmptyState({ art, title, body, action }: { art?: ReactNode; title: string; body: string; action?: ReactNode }) {
  return (
    <View style={styles.state}>
      {art}
      <AppText variant="section">{title}</AppText>
      <AppText variant="bodySoft">{body}</AppText>
      {action}
    </View>
  );
}

// ---------------------------------------------------------------------------
// Browsers draw a focus ring around inputs; this design thickens the border instead.
const webNoOutline = process.env.EXPO_OS === 'web' ? ({ outlineStyle: 'none' } as unknown as ViewStyle) : null;

const styles = StyleSheet.create({
  flex: { flex: 1 },
  wrap: { flexWrap: 'wrap' },
  danger: { color: colors.danger },
  screen: { flex: 1, backgroundColor: colors.ground },
  topStrip: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: colors.ground },
  screenContent: { paddingHorizontal: space.xl, gap: space.xl },
  pageTitle: { flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: space.md },
  section: { gap: space.md },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: space.md },
  row: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingVertical: space.sm,
    borderBottomWidth: 1,
    borderColor: colors.rule,
  },
  pressed: { opacity: 0.55 },
  inactive: { opacity: 0.4 },
  iconButton: { alignItems: 'center', justifyContent: 'center' },
  raised: { boxShadow: '0 2px 8px rgba(0, 0, 0, 0.12)' },
  button: {
    minHeight: 48,
    paddingHorizontal: space.xl,
    borderRadius: radius.full,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPlain: { minHeight: touchTarget },
  buttonLabel: { fontFamily: fonts.semibold, fontSize: 16, lineHeight: 20 },
  field: { gap: space.sm },
  fieldFloating: { paddingTop: space.sm },
  floatLabel: {
    position: 'absolute',
    maxWidth: '85%',
    fontFamily: fonts.regular,
    lineHeight: 18,
    backgroundColor: colors.ground,
  },
  inputBox: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.md,
    paddingHorizontal: space.lg,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.fieldBorder,
    backgroundColor: colors.ground,
  },
  inputBoxMultiline: { alignItems: 'flex-start', paddingVertical: space.xs },
  inputBoxFocused: { borderColor: colors.ink, borderWidth: 2, paddingHorizontal: space.lg - 0.5 },
  inputBoxError: { borderColor: colors.danger },
  input: { fontFamily: fonts.regular, fontSize: 16, color: colors.ink, flex: 1, minHeight: 48, paddingVertical: space.sm },
  inputMultiline: { minHeight: 96, textAlignVertical: 'top' },
  clear: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  topBar: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginHorizontal: -space.md, marginBottom: -space.sm },
  topBarTitle: { flex: 1, textAlign: 'center' },
  topBarTitleLeft: { textAlign: 'left' },
  topBarRight: { minWidth: 44, alignItems: 'flex-end' },
  textAction: { minHeight: touchTarget, justifyContent: 'center' },
  textActionLabel: { ...text.strong, color: colors.ink },
  // Least heights, not fixed ones, so larger text sizes fit.
  pill: {
    minHeight: 40,
    paddingHorizontal: space.lg + 2,
    borderRadius: radius.full,
    borderWidth: 1.5,
    borderColor: colors.ink,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pillLabel: { ...text.strong, color: colors.ink },
  showButton: { minHeight: touchTarget, justifyContent: 'center', paddingLeft: space.sm },
  notice: { padding: space.lg, borderRadius: radius.md },
  chips: { flexDirection: 'row', gap: space.sm },
  chipsScroll: { marginHorizontal: -space.xl, flexGrow: 0 },
  chipsInset: { paddingHorizontal: space.xl },
  chip: { minHeight: 36, paddingHorizontal: 14, borderRadius: 18, backgroundColor: colors.chip, alignItems: 'center', justifyContent: 'center' },
  chipSelected: { backgroundColor: colors.ink },
  chipWithIcon: { flexDirection: 'row', gap: 6, minHeight: 40, paddingLeft: 10, paddingRight: 14 },
  chipLabel: { ...text.strongSm, color: colors.ink },
  chipLabelSelected: { color: colors.ground },
  segmented: { flexDirection: 'row', padding: 4, borderRadius: 26, borderWidth: 1, borderColor: colors.border },
  segmentLabel: { ...text.body, color: colors.ink },
  segmentLabelSelected: { fontFamily: fonts.semibold, color: colors.ground },
  segment: { flex: 1, minHeight: touchTarget, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  underlineTabs: { flexDirection: 'row', justifyContent: 'center', gap: space.xxl },
  underlineTab: { minHeight: touchTarget, justifyContent: 'center', borderBottomWidth: 3, borderColor: 'transparent' },
  underlineTabSelected: { borderColor: colors.ink },
  underlineTabLabel: { fontFamily: fonts.medium, fontSize: 17, color: colors.ink },
  state: { gap: space.sm, paddingVertical: space.xxl },
});
