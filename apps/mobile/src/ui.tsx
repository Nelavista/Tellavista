/**
 * Native primitives, on the shared design tokens.
 *
 * The visual rules live in `docs/design/UI-PRINCIPLES.md`. The signed-in app is
 * the dark surface (design-tokens: "Dark: the signed-in app"), so the principles
 * apply in their dark form:
 * - depth comes from tone (bg → surface → raised), not from borders;
 * - the one primary action is an inverted pill (light fill, dark text);
 * - the accent (Nelavista blue) signals, it does not decorate;
 * - everything interactive is a pill or a circle, at least 44pt;
 * - two weights per view (400 and 700); hierarchy comes from size and tone.
 *
 * Screens should compose these rather than add their own borders or colours.
 */
import { colors, spacing } from '@nelavista/design-tokens';
import * as React from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { Route } from './lib/deepLink';

/** Shape and depth tokens for the mobile surface (see UI-PRINCIPLES §3, §5, §13). */
export const shape = {
  card: 24,
  tile: 16,
  pill: 999,
  control: 52,
  chip: 36,
  iconButton: 40,
  /** Space left under scroll content so the floating tab bar never covers it. */
  tabBarClearance: 112,
} as const;

const tint = {
  ok: { fill: 'rgba(45, 212, 191, 0.14)', text: colors.success },
  warn: { fill: 'rgba(245, 185, 66, 0.14)', text: colors.warning },
  bad: { fill: 'rgba(255, 107, 107, 0.14)', text: colors.danger },
  info: { fill: colors.accentSubtle, text: colors.accentStrong },
  muted: { fill: colors.surfaceRaised, text: colors.textMuted },
} as const;

const softShadow: ViewStyle = Platform.select<ViewStyle>({
  ios: { shadowColor: '#000', shadowOpacity: 0.28, shadowRadius: 24, shadowOffset: { width: 0, height: 12 } },
  android: { elevation: 6 },
  default: {},
}) as ViewStyle;

/**
 * The shell provides navigation through context, so a screen's back button pops
 * the real stack instead of jumping to a hard-coded parent.
 */
export type Nav = {
  navigate: (route: Route) => void;
  back: () => void;
  replace: (route: Route) => void;
};

export const NavContext = React.createContext<Nav | null>(null);

export function useNav(): Nav {
  const nav = React.useContext(NavContext);
  if (!nav) throw new Error('useNav must be used inside the signed-in shell');
  return nav;
}

/** True when the screen is inside the signed-in shell, which draws the floating tab bar. */
const InShell = React.createContext(false);
export const ShellProvider = InShell.Provider;

/** Circular utility button (back, share, close). */
export function IconButton({
  label,
  glyph,
  onPress,
}: {
  label: string;
  glyph: string;
  onPress: () => void;
}): JSX.Element {
  return (
    <Pressable
      accessibilityLabel={label}
      accessibilityRole="button"
      hitSlop={6}
      onPress={onPress}
      style={({ pressed }) => [styles.iconButton, pressed ? styles.pressed : null]}
    >
      <Text style={styles.iconGlyph}>{glyph}</Text>
    </Pressable>
  );
}

export function Screen({
  title,
  eyebrow,
  children,
  onBack,
  right,
  onRefresh,
  refreshing = false,
  scroll = true,
}: {
  title: string;
  /** Small coloured label above a root screen's title. */
  eyebrow?: string;
  children: React.ReactNode;
  /** Shows a back control. Inside the shell it pops the stack; the function is the fallback outside it. */
  onBack?: () => void;
  right?: React.ReactNode;
  /** Enables pull-to-refresh. */
  onRefresh?: () => void;
  refreshing?: boolean;
  scroll?: boolean;
}): JSX.Element {
  const insets = useSafeAreaInsets();
  const nav = React.useContext(NavContext);
  const inShell = React.useContext(InShell);
  const goBack = onBack ? (nav ? nav.back : onBack) : null;
  const bottom = (inShell ? shape.tabBarClearance : spacing.xxl) + insets.bottom;
  const top = Math.max(insets.top, spacing.md) + spacing.sm;

  // Detail screens: circular back + centred title + optional action.
  // Root screens: a large left-aligned title, the one focal point of the header.
  const header = goBack ? (
    <View style={[styles.header, { paddingTop: top }]}>
      <IconButton glyph="‹" label="Go back" onPress={goBack} />
      <Text accessibilityRole="header" numberOfLines={1} style={styles.titleCentered}>
        {title}
      </Text>
      <View style={styles.headerSide}>{right}</View>
    </View>
  ) : (
    <View style={[styles.rootHeader, { paddingTop: top }]}>
      <View style={{ flex: 1 }}>
        {eyebrow ? <Text style={styles.eyebrow}>{eyebrow}</Text> : null}
        <Text accessibilityRole="header" numberOfLines={2} style={styles.titleLarge}>
          {title}
        </Text>
      </View>
      {right}
    </View>
  );

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.screen}>
      {header}
      {scroll ? (
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: bottom }]}
          keyboardShouldPersistTaps="handled"
          refreshControl={
            onRefresh ? (
              <RefreshControl onRefresh={onRefresh} refreshing={refreshing} tintColor={colors.accent} />
            ) : undefined
          }
        >
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, { flex: 1, paddingBottom: bottom }]}>{children}</View>
      )}
    </KeyboardAvoidingView>
  );
}

/** Text inside an inverted card flips to the page colour automatically. */
const Inverted = React.createContext(false);

/** A surface one tonal step above the page. `tone="inverted"` marks the one "now" item. */
export function Card({
  children,
  tone = 'default',
}: {
  children: React.ReactNode;
  tone?: 'default' | 'tinted' | 'inverted';
}): JSX.Element {
  return (
    <Inverted.Provider value={tone === 'inverted'}>
      <View style={[styles.card, tone === 'tinted' ? styles.cardTinted : tone === 'inverted' ? styles.cardInverted : null]}>
        {children}
      </View>
    </Inverted.Provider>
  );
}

export function H2({ children }: { children: React.ReactNode }): JSX.Element {
  const inverted = React.useContext(Inverted);
  return (
    <Text accessibilityRole="header" style={[styles.h2, inverted ? styles.onInverted : null]}>
      {children}
    </Text>
  );
}

/** Two-tone headline: the first part strong, the second muted. */
export function Headline({ strong, soft }: { strong: string; soft?: string }): JSX.Element {
  const inverted = React.useContext(Inverted);
  return (
    <Text accessibilityRole="header" style={[styles.headline, inverted ? styles.onInverted : null]}>
      {strong}
      {soft ? <Text style={[styles.headlineSoft, inverted ? styles.onInvertedMuted : null]}> {soft}</Text> : null}
    </Text>
  );
}

export function Eyebrow({ children }: { children: React.ReactNode }): JSX.Element {
  const inverted = React.useContext(Inverted);
  return <Text style={[styles.eyebrow, inverted ? { color: colors.accentSubtle } : null]}>{children}</Text>;
}

export function Body({ children }: { children: React.ReactNode }): JSX.Element {
  const inverted = React.useContext(Inverted);
  return <Text style={[styles.body, inverted ? styles.onInverted : null]}>{children}</Text>;
}

export function Muted({ children }: { children: React.ReactNode }): JSX.Element {
  const inverted = React.useContext(Inverted);
  return <Text style={[styles.muted, inverted ? styles.onInvertedMuted : null]}>{children}</Text>;
}

export function Divider(): JSX.Element {
  return <View style={styles.divider} />;
}

export function Button({
  label,
  onPress,
  disabled,
  tone = 'primary',
  accessibilityHint,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** One `primary` per screen; everything else is `ghost`. */
  tone?: 'primary' | 'ghost' | 'danger';
  accessibilityHint?: string;
}): JSX.Element {
  return (
    <Pressable
      accessibilityHint={accessibilityHint}
      accessibilityRole="button"
      accessibilityState={{ disabled: Boolean(disabled) }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        tone === 'ghost' ? styles.buttonGhost : null,
        tone === 'danger' ? styles.buttonDanger : null,
        disabled ? styles.buttonDisabled : null,
        pressed && !disabled ? styles.pressed : null,
      ]}
    >
      <Text
        style={[
          styles.buttonText,
          tone === 'ghost' ? styles.buttonTextGhost : tone === 'danger' ? styles.buttonTextDanger : null,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function Field({
  label,
  hint,
  ...props
}: React.ComponentProps<typeof TextInput> & { label: string; hint?: string }): JSX.Element {
  return (
    <View style={styles.field}>
      <Text style={styles.label}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        placeholderTextColor={colors.textSubtle}
        style={[styles.input, props.multiline ? styles.textArea : null]}
        {...props}
      />
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

export function Row({ children }: { children: React.ReactNode }): JSX.Element {
  return <View style={styles.row}>{children}</View>;
}

/** Semantic micro-badge: tinted fill, same-hue text, no border. */
export function Badge({
  label,
  tone = 'muted',
}: {
  label: string;
  tone?: 'ok' | 'warn' | 'bad' | 'info' | 'muted';
}): JSX.Element {
  return (
    <View style={[styles.badge, { backgroundColor: tint[tone].fill }]}>
      <Text style={[styles.badgeText, { color: tint[tone].text }]}>{label}</Text>
    </View>
  );
}

export function Loading(): JSX.Element {
  return (
    <View accessibilityLabel="Loading" style={styles.loading}>
      <ActivityIndicator color={colors.accent} />
      <Text style={styles.muted}>Loading…</Text>
    </View>
  );
}

export function ErrorText({ message }: { message: string | null }): JSX.Element | null {
  if (!message) return null;
  return (
    <Text accessibilityLiveRegion="polite" accessibilityRole="alert" style={styles.error}>
      {message}
    </Text>
  );
}

export function Note({ message }: { message: string | null }): JSX.Element | null {
  if (!message) return null;
  return (
    <Text accessibilityLiveRegion="polite" style={styles.note}>
      {message}
    </Text>
  );
}

/** A tappable card that opens another screen: identifier, meta, tags, then the arrow. */
export function ListRow({
  title,
  subtitle,
  meta,
  badge,
  onPress,
}: {
  title: string;
  subtitle?: string | null;
  meta?: string | null;
  badge?: React.ReactNode;
  onPress: () => void;
}): JSX.Element {
  return (
    <Pressable
      accessibilityHint="Opens the details"
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.card, styles.listRow, pressed ? styles.pressed : null]}
    >
      <View style={{ flex: 1, gap: 6 }}>
        <Text style={styles.h2}>{title}</Text>
        {subtitle ? <Text style={styles.body}>{subtitle}</Text> : null}
        {meta ? <Text style={styles.muted}>{meta}</Text> : null}
        {badge ? <View style={styles.row}>{badge}</View> : null}
      </View>
      <View style={styles.chevronWrap}>
        <Text style={styles.chevron}>›</Text>
      </View>
    </Pressable>
  );
}

/** Single-choice filter chips that scroll sideways; `null` value means "all". */
export function Chips<T extends string>({
  options,
  value,
  onChange,
  allLabel = 'All',
}: {
  options: ReadonlyArray<{ value: T; label: string }>;
  value: T | null;
  onChange: (value: T | null) => void;
  allLabel?: string | null;
}): JSX.Element {
  const items: Array<{ value: T | null; label: string }> = allLabel
    ? [{ value: null, label: allLabel }, ...options]
    : [...options];
  return (
    <ScrollView
      contentContainerStyle={styles.chips}
      horizontal
      showsHorizontalScrollIndicator={false}
      style={styles.chipsBleed}
    >
      {items.map((item) => {
        const selected = item.value === value;
        return (
          <Pressable
            accessibilityRole="button"
            accessibilityState={{ selected }}
            key={item.value ?? '__all'}
            onPress={() => onChange(item.value)}
            style={({ pressed }) => [styles.chip, selected ? styles.chipSelected : null, pressed ? styles.pressed : null]}
          >
            <Text style={[styles.chipText, selected ? styles.chipTextSelected : null]}>{item.label}</Text>
          </Pressable>
        );
      })}
    </ScrollView>
  );
}

export function Checkbox({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}): JSX.Element {
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      onPress={() => onChange(!checked)}
      style={styles.checkRow}
    >
      <View style={[styles.checkBox, checked ? styles.checkBoxOn : null]}>
        {checked ? <Text style={styles.checkMark}>✓</Text> : null}
      </View>
      <Text style={[styles.body, { flex: 1 }]}>{label}</Text>
    </Pressable>
  );
}

/** Designed empty state: says what is empty and what to do next. */
export function Empty({ title, body, action }: { title: string; body?: string; action?: React.ReactNode }): JSX.Element {
  return (
    <View style={styles.empty}>
      <Text style={[styles.h2, { textAlign: 'center' }]}>{title}</Text>
      {body ? <Text style={[styles.muted, { textAlign: 'center' }]}>{body}</Text> : null}
      {action}
    </View>
  );
}

/** A section with an eyebrow label. */
export function Section({ title, children }: { title: string; children: React.ReactNode }): JSX.Element {
  return (
    <View style={{ gap: spacing.md, marginTop: spacing.sm }}>
      <Text accessibilityRole="header" style={styles.eyebrow}>
        {title}
      </Text>
      {children}
    </View>
  );
}

/** Oversized numeral with a tiny label. */
export function Stat({ label, value }: { label: string; value: string }): JSX.Element {
  const inverted = React.useContext(Inverted);
  return (
    <View style={styles.stat}>
      <Text style={[styles.statValue, inverted ? styles.onInverted : null]}>{value}</Text>
      <Text style={[styles.statLabel, inverted ? styles.onInvertedMuted : null]}>{label}</Text>
    </View>
  );
}

/** Horizontal progress bar with its percentage beside it. */
export function Progress({ percent, label }: { percent: number; label?: string }): JSX.Element {
  const clamped = Math.max(0, Math.min(100, Math.round(percent)));
  return (
    <View
      accessibilityLabel={label ?? `${clamped} percent complete`}
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 0, max: 100, now: clamped }}
      style={styles.progressRow}
    >
      <View style={styles.progressTrack}>
        <View style={[styles.progressFill, { width: `${clamped}%` }]} />
      </View>
      <Text style={styles.statLabel}>{clamped}%</Text>
    </View>
  );
}

export const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  header: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  headerSide: { minWidth: shape.iconButton, alignItems: 'flex-end' },
  rootHeader: {
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.lg,
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: spacing.md,
  },
  titleCentered: { flex: 1, color: colors.text, fontSize: 17, fontWeight: '700', textAlign: 'center' },
  titleLarge: { color: colors.text, fontSize: 30, fontWeight: '700', letterSpacing: -0.6, lineHeight: 36 },
  eyebrow: {
    color: colors.accentStrong,
    fontSize: 12,
    fontWeight: '400',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  headline: { color: colors.text, fontSize: 24, fontWeight: '700', letterSpacing: -0.4, lineHeight: 30 },
  headlineSoft: { color: colors.textSubtle, fontWeight: '700' },
  iconButton: {
    width: shape.iconButton,
    height: shape.iconButton,
    borderRadius: shape.pill,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconGlyph: { color: colors.text, fontSize: 24, lineHeight: 26, fontWeight: '400' },
  content: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: shape.card,
    padding: spacing.xl - 4,
    gap: spacing.sm,
  },
  cardTinted: { backgroundColor: colors.accentSubtle },
  cardInverted: { backgroundColor: colors.text },
  onInverted: { color: colors.bg },
  onInvertedMuted: { color: colors.surfaceRaised, opacity: 0.75 },
  listRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  chevronWrap: {
    width: 32,
    height: 32,
    borderRadius: shape.pill,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  chevron: { color: colors.textMuted, fontSize: 20, lineHeight: 22 },
  pressed: { opacity: 0.85, transform: [{ scale: 0.97 }] },
  h2: { color: colors.text, fontSize: 16, fontWeight: '700', lineHeight: 22 },
  body: { color: colors.text, fontSize: 15, lineHeight: 22, fontWeight: '400' },
  muted: { color: colors.textMuted, fontSize: 13, lineHeight: 19, fontWeight: '400' },
  label: { color: colors.textMuted, fontSize: 13, marginBottom: 6, marginLeft: 4 },
  hint: { color: colors.textSubtle, fontSize: 12, marginTop: 6, marginLeft: 4 },
  field: { gap: 0 },
  input: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: shape.pill,
    color: colors.text,
    fontSize: 15,
    paddingHorizontal: 20,
    paddingVertical: 14,
    minHeight: shape.control,
  },
  textArea: { minHeight: 120, borderRadius: shape.tile + 4, paddingTop: 16, textAlignVertical: 'top' },
  button: {
    backgroundColor: colors.text,
    borderRadius: shape.pill,
    paddingVertical: 14,
    paddingHorizontal: 24,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: shape.control,
  },
  buttonGhost: { backgroundColor: colors.surfaceRaised },
  buttonDanger: { backgroundColor: tint.bad.fill },
  buttonDisabled: { opacity: 0.45 },
  buttonText: { color: colors.bg, fontWeight: '700', fontSize: 15 },
  buttonTextGhost: { color: colors.text },
  buttonTextDanger: { color: colors.danger },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: spacing.xs },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, alignItems: 'center' },
  badge: { borderRadius: shape.pill, paddingHorizontal: 10, paddingVertical: 3, alignSelf: 'flex-start' },
  badgeText: { fontSize: 12, fontWeight: '700' },
  loading: { alignItems: 'center', gap: spacing.sm, padding: spacing.xxl },
  error: { color: colors.danger, fontSize: 13, lineHeight: 19 },
  note: { color: colors.info, fontSize: 13, lineHeight: 19 },
  chipsBleed: { marginHorizontal: -spacing.lg },
  chips: { gap: spacing.sm, paddingHorizontal: spacing.lg, paddingVertical: 2 },
  chip: {
    backgroundColor: colors.surfaceRaised,
    borderRadius: shape.pill,
    paddingHorizontal: 16,
    minHeight: shape.chip,
    justifyContent: 'center',
  },
  chipSelected: { backgroundColor: colors.text },
  chipText: { color: colors.textMuted, fontSize: 13, fontWeight: '400' },
  chipTextSelected: { color: colors.bg, fontWeight: '700' },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, minHeight: 44 },
  checkBox: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkBoxOn: { backgroundColor: colors.accent },
  checkMark: { color: colors.accentContrast, fontWeight: '700', fontSize: 14 },
  empty: {
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing['4xl'],
    paddingHorizontal: spacing.xl,
  },
  stat: { flex: 1, minWidth: 90, gap: 2 },
  statValue: { color: colors.text, fontSize: 32, fontWeight: '700', letterSpacing: -0.8 },
  statLabel: { color: colors.textMuted, fontSize: 12, fontWeight: '400' },
  progressRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  progressTrack: {
    flex: 1,
    height: 8,
    borderRadius: shape.pill,
    backgroundColor: colors.surfaceRaised,
    overflow: 'hidden',
  },
  progressFill: { height: 8, borderRadius: shape.pill, backgroundColor: colors.accent },
  floating: softShadow,
});
