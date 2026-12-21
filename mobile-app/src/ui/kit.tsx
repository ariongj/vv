// The building blocks of every screen: text, cards, buttons, fields, badges and
// the states a screen can be in. They follow the website's look (cards on a pale
// paper, a red accent, status badges in calm tones) and the phone's appearance.
// No component here shows an ordinal number: order is shown by position alone.

import * as Haptics from "expo-haptics";
import { type ReactNode, type Ref, useState } from "react";
import {
  ActivityIndicator,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  type ScrollViewInstance,
  type StyleProp,
  Text,
  TextInput,
  type TextInputInstance,
  type TextInputProps,
  type TextStyle,
  View,
  type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { Art, type ArtName } from "./Art";
import { Icon, type IconName } from "./Icon";
import { radius, space, type Tone, toneColors, type as typeScale, useTheme } from "./theme";

type Variant = keyof typeof typeScale;
type Ink = "ink" | "muted" | "accent" | "success" | "warning" | "onAccent" | "inverse";

export function T({
  children,
  variant = "body",
  ink = "ink",
  style,
  lines,
  selectable,
  accessibilityRole,
}: {
  children: ReactNode;
  variant?: Variant;
  ink?: Ink;
  style?: StyleProp<TextStyle>;
  lines?: number;
  selectable?: boolean;
  accessibilityRole?: "header" | "text" | "link" | "alert";
}) {
  const { colors } = useTheme();
  const color = {
    ink: colors.ink,
    muted: colors.muted,
    accent: colors.accentInk,
    success: colors.successInk,
    warning: colors.warningInk,
    onAccent: colors.onAccent,
    inverse: colors.inverseInk,
  }[ink];
  return (
    <Text
      style={[typeScale[variant], { color }, style]}
      numberOfLines={lines}
      selectable={selectable}
      accessibilityRole={
        accessibilityRole ?? (variant === "title" || variant === "display" ? "header" : undefined)
      }
      maxFontSizeMultiplier={1.6}
    >
      {children}
    </Text>
  );
}

/** A scrolling screen on the paper colour, with pull to refresh when the screen can load again. */
export function Screen({
  children,
  refreshing = false,
  onRefresh,
  padded = true,
  contentStyle,
  keyboard,
  ref,
}: {
  children: ReactNode;
  refreshing?: boolean;
  onRefresh?: () => void;
  padded?: boolean;
  contentStyle?: StyleProp<ViewStyle>;
  keyboard?: boolean;
  ref?: Ref<ScrollViewInstance>;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      ref={ref}
      style={{ flex: 1, backgroundColor: colors.paper }}
      contentContainerStyle={[
        padded && { padding: space.lg, gap: space.lg },
        { paddingBottom: space.xxl + insets.bottom },
        contentStyle,
      ]}
      contentInsetAdjustmentBehavior="automatic"
      keyboardShouldPersistTaps="handled"
      keyboardDismissMode={keyboard ? "interactive" : "on-drag"}
      automaticallyAdjustKeyboardInsets={keyboard}
      refreshControl={
        onRefresh ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={colors.accent}
            colors={[colors.accent]}
            progressBackgroundColor={colors.surface}
          />
        ) : undefined
      }
    >
      {children}
    </ScrollView>
  );
}

export function Card({
  children,
  onPress,
  style,
  tone,
  accessibilityLabel,
  accessibilityHint,
  padded = true,
}: {
  children: ReactNode;
  onPress?: () => void;
  style?: StyleProp<ViewStyle>;
  tone?: Tone;
  accessibilityLabel?: string;
  accessibilityHint?: string;
  padded?: boolean;
}) {
  const { colors } = useTheme();
  const toned = tone && tone !== "neutral" ? toneColors(colors, tone) : null;
  const base: ViewStyle = {
    backgroundColor: toned ? toned.surface : colors.surface,
    borderColor: toned ? toned.line : colors.line,
    borderWidth: 1,
    borderRadius: radius.xl,
    padding: padded ? space.lg : 0,
    gap: space.sm,
    overflow: "hidden",
  };
  if (!onPress) return <View style={[base, style]}>{children}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityHint={accessibilityHint}
      android_ripple={{ color: colors.line }}
      style={({ pressed }) => [base, pressed && Platform.OS === "ios" && { opacity: 0.72 }, style]}
    >
      {children}
    </Pressable>
  );
}

type ButtonKind = "primary" | "secondary" | "ghost" | "danger";

export function Button({
  label,
  onPress,
  kind = "primary",
  icon,
  busy = false,
  disabled = false,
  compact = false,
  accessibilityHint,
  style,
}: {
  label: string;
  onPress: () => void;
  kind?: ButtonKind;
  icon?: IconName;
  busy?: boolean;
  disabled?: boolean;
  compact?: boolean;
  accessibilityHint?: string;
  style?: StyleProp<ViewStyle>;
}) {
  const { colors } = useTheme();
  const palette = {
    primary: { bg: colors.accent, ink: colors.onAccent, line: colors.accent },
    secondary: { bg: colors.surface, ink: colors.ink, line: colors.field },
    ghost: { bg: "transparent", ink: colors.accentInk, line: "transparent" },
    danger: { bg: colors.surface, ink: colors.accentInk, line: colors.accent },
  }[kind];
  const off = disabled || busy;
  return (
    <Pressable
      onPress={() => {
        if (off) return;
        if (kind === "primary") void Haptics.selectionAsync().catch(() => undefined);
        onPress();
      }}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={accessibilityHint}
      accessibilityState={{ disabled: off, busy }}
      hitSlop={compact ? 6 : 0}
      style={({ pressed }) => [
        {
          minHeight: compact ? 40 : 50,
          paddingHorizontal: compact ? space.md : space.lg,
          borderRadius: radius.lg,
          backgroundColor: palette.bg,
          borderColor: palette.line,
          borderWidth: kind === "ghost" ? 0 : 1,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "center",
          gap: space.sm,
          opacity: disabled ? 0.45 : pressed ? 0.75 : 1,
        },
        style,
      ]}
    >
      {busy ? (
        <ActivityIndicator color={palette.ink} />
      ) : icon ? (
        <Icon name={icon} size={compact ? 18 : 20} color={palette.ink} />
      ) : null}
      <Text
        style={[compact ? typeScale.smallStrong : typeScale.bodyStrong, { color: palette.ink }]}
        maxFontSizeMultiplier={1.4}
      >
        {label}
      </Text>
    </Pressable>
  );
}

/** A status word in its tone, as the website's badges show it. */
export function Badge({ label, tone = "neutral", icon }: { label: string; tone?: Tone; icon?: IconName }) {
  const { colors } = useTheme();
  const c = toneColors(colors, tone);
  return (
    <View
      style={{
        flexDirection: "row",
        alignItems: "center",
        gap: 5,
        alignSelf: "flex-start",
        backgroundColor: c.surface,
        borderColor: c.line,
        borderWidth: 1,
        borderRadius: radius.round,
        paddingHorizontal: 10,
        paddingVertical: 3,
      }}
    >
      {icon ? <Icon name={icon} size={14} color={c.ink} strokeWidth={2} /> : null}
      <Text style={[typeScale.caption, { color: c.ink }]} maxFontSizeMultiplier={1.4}>
        {label}
      </Text>
    </View>
  );
}

/** A filter or choice among a few named options; the chosen one is filled. */
export function Segmented<V extends string>({
  options,
  value,
  onChange,
  label,
}: {
  options: readonly { value: V; label: string }[];
  value: V;
  onChange: (value: V) => void;
  label: string;
}) {
  const { colors } = useTheme();
  return (
    <View
      accessibilityRole="tablist"
      accessibilityLabel={label}
      style={{
        flexDirection: "row",
        backgroundColor: colors.raised,
        borderColor: colors.line,
        borderWidth: 1,
        borderRadius: radius.lg,
        padding: 3,
        gap: 3,
      }}
    >
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => {
              if (!selected) void Haptics.selectionAsync().catch(() => undefined);
              onChange(option.value);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected }}
            style={{
              flex: 1,
              minHeight: 38,
              borderRadius: radius.md,
              alignItems: "center",
              justifyContent: "center",
              paddingHorizontal: space.sm,
              backgroundColor: selected ? colors.surface : "transparent",
              borderWidth: selected ? 1 : 0,
              borderColor: colors.line,
            }}
          >
            <Text
              style={[typeScale.smallStrong, { color: selected ? colors.ink : colors.muted }]}
              numberOfLines={1}
              maxFontSizeMultiplier={1.3}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/** A choice chip in a row of filters or options. */
export function Chip({
  label,
  selected,
  onPress,
  icon,
}: {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: IconName;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected }}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        minHeight: 38,
        paddingHorizontal: 14,
        borderRadius: radius.round,
        borderWidth: 1,
        borderColor: selected ? colors.ink : colors.line,
        backgroundColor: selected ? colors.ink : colors.surface,
        opacity: pressed ? 0.75 : 1,
      })}
    >
      {icon ? <Icon name={icon} size={16} color={selected ? colors.paper : colors.muted} /> : null}
      <Text
        style={[typeScale.smallStrong, { color: selected ? colors.paper : colors.ink }]}
        maxFontSizeMultiplier={1.3}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export type FieldProps = Omit<TextInputProps, "style" | "ref"> & {
  label: string;
  hint?: string;
  error?: string | null;
  ref?: Ref<TextInputInstance>;
};

export function Field({ label, hint, error, multiline, ref, ...input }: FieldProps) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ gap: 6 }}>
      <T variant="smallStrong">{label}</T>
      {hint ? (
        <T variant="small" ink="muted">
          {hint}
        </T>
      ) : null}
      <TextInput
        ref={ref}
        {...input}
        multiline={multiline}
        accessibilityLabel={label}
        accessibilityHint={error ?? hint}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        onFocus={(event) => {
          setFocused(true);
          input.onFocus?.(event);
        }}
        onBlur={(event) => {
          setFocused(false);
          input.onBlur?.(event);
        }}
        style={[
          typeScale.body,
          {
            color: colors.ink,
            backgroundColor: colors.surface,
            borderWidth: focused || error ? 2 : 1,
            borderColor: error ? colors.accent : focused ? colors.focus : colors.field,
            borderRadius: radius.lg,
            paddingHorizontal: space.md,
            paddingVertical: multiline ? space.md : 0,
            minHeight: multiline ? 120 : 50,
            textAlignVertical: multiline ? "top" : "center",
          },
        ]}
      />
      {error ? (
        <View
          style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }}
          accessibilityLiveRegion="polite"
        >
          <Icon name="alert" size={16} color={colors.accentInk} />
          <T variant="small" ink="accent" style={{ flex: 1 }}>
            {error}
          </T>
        </View>
      ) : null}
    </View>
  );
}

/** A tick box with its sentence; the whole row is the target. */
export function Check({
  label,
  hint,
  checked,
  onChange,
  error,
}: {
  label: string;
  hint?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  error?: string | null;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => onChange(!checked)}
      accessibilityRole="checkbox"
      accessibilityState={{ checked }}
      accessibilityLabel={label}
      accessibilityHint={error ?? hint}
      style={{ flexDirection: "row", gap: space.md, alignItems: "flex-start", paddingVertical: space.xs }}
    >
      <View
        style={{
          width: 24,
          height: 24,
          marginTop: 1,
          borderRadius: radius.sm,
          borderWidth: 2,
          borderColor: error ? colors.accent : checked ? colors.accent : colors.field,
          backgroundColor: checked ? colors.accent : colors.surface,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {checked ? <Icon name="check" size={16} color={colors.onAccent} strokeWidth={2.5} /> : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="body">{label}</T>
        {hint ? (
          <T variant="small" ink="muted">
            {hint}
          </T>
        ) : null}
        {error ? (
          <T variant="small" ink="accent">
            {error}
          </T>
        ) : null}
      </View>
    </Pressable>
  );
}

/** One choice of a group where only one can be chosen. */
export function Radio({
  label,
  hint,
  selected,
  onPress,
}: {
  label: string;
  hint?: string;
  selected: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ selected }}
      accessibilityLabel={label}
      accessibilityHint={hint}
      style={({ pressed }) => ({
        flexDirection: "row",
        gap: space.md,
        alignItems: "center",
        padding: space.md,
        borderRadius: radius.lg,
        borderWidth: selected ? 2 : 1,
        borderColor: selected ? colors.accent : colors.line,
        backgroundColor: selected ? colors.softAccent : colors.surface,
        opacity: pressed ? 0.8 : 1,
      })}
    >
      <View
        style={{
          width: 22,
          height: 22,
          borderRadius: 11,
          borderWidth: 2,
          borderColor: selected ? colors.accent : colors.field,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {selected ? (
          <View style={{ width: 10, height: 10, borderRadius: 5, backgroundColor: colors.accent }} />
        ) : null}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="bodyStrong">{label}</T>
        {hint ? (
          <T variant="small" ink="muted">
            {hint}
          </T>
        ) : null}
      </View>
    </Pressable>
  );
}

/** A line of a list: an icon, a title with a line under it, and a way on. */
export function Row({
  icon,
  title,
  subtitle,
  onPress,
  right,
  tone,
  accessibilityHint,
}: {
  icon?: IconName;
  title: string;
  subtitle?: string;
  onPress?: () => void;
  right?: ReactNode;
  tone?: Tone;
  accessibilityHint?: string;
}) {
  const { colors } = useTheme();
  const toned = toneColors(colors, tone ?? "neutral");
  const content = (
    <>
      {icon ? (
        <View
          style={{
            width: 40,
            height: 40,
            borderRadius: radius.lg,
            backgroundColor: tone ? toned.surface : colors.raised,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name={icon} size={20} color={tone ? toned.ink : colors.ink} />
        </View>
      ) : null}
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="bodyStrong" lines={3}>
          {title}
        </T>
        {subtitle ? (
          <T variant="small" ink="muted" lines={3}>
            {subtitle}
          </T>
        ) : null}
      </View>
      {right}
      {onPress && !right ? <Icon name="chevron" size={18} color={colors.muted} /> : null}
    </>
  );
  const style: ViewStyle = {
    flexDirection: "row",
    alignItems: "center",
    gap: space.md,
    paddingVertical: space.md,
    minHeight: 56,
  };
  if (!onPress) return <View style={style}>{content}</View>;
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={subtitle ? `${title}. ${subtitle}` : title}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [style, { opacity: pressed ? 0.6 : 1 }]}
    >
      {content}
    </Pressable>
  );
}

export function Divider() {
  const { colors } = useTheme();
  return <View style={{ height: 1, backgroundColor: colors.line }} />;
}

/** A heading over a group of cards, with an optional way to see all of it. */
export function Section({
  title,
  action,
  children,
  hint,
}: {
  title: string;
  action?: { label: string; onPress: () => void };
  children: ReactNode;
  hint?: string;
}) {
  return (
    <View style={{ gap: space.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="heading" accessibilityRole="header">
            {title}
          </T>
          {hint ? (
            <T variant="small" ink="muted">
              {hint}
            </T>
          ) : null}
        </View>
        {action ? (
          // The button's own padding would push its text off the card's edge and the heading off its rhythm.
          <View style={{ marginRight: -space.md, marginVertical: -space.sm }}>
            <Button kind="ghost" compact label={action.label} onPress={action.onPress} />
          </View>
        ) : null}
      </View>
      {children}
    </View>
  );
}

/** A message in a tone: a refusal, a warning, a confirmation or a note. */
export function Notice({
  tone = "neutral",
  title,
  body,
  icon,
  action,
}: {
  tone?: Tone;
  title: string;
  body?: string;
  icon?: IconName;
  action?: { label: string; onPress: () => void };
}) {
  const { colors } = useTheme();
  const c = toneColors(colors, tone);
  const glyph: IconName =
    icon ??
    (tone === "success" ? "check" : tone === "warning" ? "clock" : tone === "accent" ? "alert" : "info");
  return (
    <View
      accessibilityRole={tone === "accent" ? "alert" : undefined}
      accessibilityLiveRegion="polite"
      style={{
        flexDirection: "row",
        gap: space.md,
        backgroundColor: c.surface,
        borderColor: c.line,
        borderWidth: 1,
        borderRadius: radius.lg,
        padding: space.md,
      }}
    >
      <Icon name={glyph} size={20} color={c.ink} />
      <View style={{ flex: 1, gap: 4 }}>
        <T variant="bodyStrong" style={{ color: c.ink }}>
          {title}
        </T>
        {body ? <T variant="small">{body}</T> : null}
        {action ? (
          <View style={{ alignItems: "flex-start" }}>
            <Button
              kind="ghost"
              compact
              label={action.label}
              onPress={action.onPress}
              style={{ paddingHorizontal: 0 }}
            />
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** What a screen shows when there is nothing in it yet, with the next thing to do. */
export function Empty({
  art,
  icon,
  title,
  body,
  action,
}: {
  art?: ArtName;
  icon?: IconName;
  title: string;
  body?: string;
  action?: { label: string; onPress: () => void };
}) {
  const { colors } = useTheme();
  return (
    <Card style={{ alignItems: "center", paddingVertical: space.xl, gap: space.md }}>
      {art ? <Art name={art} height={140} style={{ width: "100%" }} /> : null}
      {icon && !art ? (
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: 28,
            backgroundColor: colors.raised,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name={icon} size={26} color={colors.muted} />
        </View>
      ) : null}
      <T variant="heading" style={{ textAlign: "center" }}>
        {title}
      </T>
      {body ? (
        <T variant="small" ink="muted" style={{ textAlign: "center" }}>
          {body}
        </T>
      ) : null}
      {action ? <Button kind="secondary" compact label={action.label} onPress={action.onPress} /> : null}
    </Card>
  );
}

export function Loading({ label = "Po ngarkohet…" }: { label?: string }) {
  const { colors } = useTheme();
  return (
    <View
      style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: space.xl, gap: space.md }}
      accessibilityRole="progressbar"
      accessibilityLabel={label}
    >
      <ActivityIndicator color={colors.accent} size="large" />
      <T variant="small" ink="muted">
        {label}
      </T>
    </View>
  );
}

/** A screen that could not load, with the server's sentence and a way to try again. */
export function Failed({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <View style={{ padding: space.lg }}>
      <Notice
        tone="accent"
        title="Nuk u ngarkua"
        body={message}
        action={{ label: "Provo përsëri", onPress: onRetry }}
      />
    </View>
  );
}

/** A bar for a share of a real limit; no step or ordinal is shown with it. */
export function Bar({ value, tone = "accent", label }: { value: number; tone?: Tone; label: string }) {
  const { colors } = useTheme();
  const c = toneColors(colors, tone);
  const share = Math.max(0, Math.min(1, value));
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      accessibilityValue={{ min: 0, max: 100, now: Math.round(share * 100) }}
      style={{ height: 8, borderRadius: 4, backgroundColor: colors.raised, overflow: "hidden" }}
    >
      <View
        style={{
          width: `${share * 100}%`,
          height: "100%",
          backgroundColor: tone === "neutral" ? colors.muted : c.line,
        }}
      />
    </View>
  );
}

/** A labelled value, such as a reference or a date, in a two column fact list. */
export function Fact({ label, value, selectable }: { label: string; value: string; selectable?: boolean }) {
  return (
    <View style={{ gap: 2 }}>
      <T variant="caption" ink="muted" style={{ textTransform: "uppercase" }}>
        {label}
      </T>
      <T variant="bodyStrong" selectable={selectable}>
        {value}
      </T>
    </View>
  );
}
