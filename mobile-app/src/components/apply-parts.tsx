// Pieces the application screens share: a reference with a copy control, the card that
// says where an account stands on its road into membership, and what happens after an
// application is sent. Ported from app/apliko/CopyReference.tsx and
// app/apliko/ApplicationStatus.tsx, in the same words.

import * as Clipboard from "expo-clipboard";
import * as Haptics from "expo-haptics";
import { type ReactNode, useEffect, useState } from "react";
import { AccessibilityInfo, View } from "react-native";

import { formatDate } from "@/lib/format";

import { applicationStatusName, reasonLabel, STATUS_VIEWS, type StatusKind } from "~/lib/apply-status";
import { Art } from "~/ui/Art";
import { Icon } from "~/ui/Icon";
import { Button, Card, Row, T } from "~/ui/kit";
import { radius, space, toneColors, useTheme } from "~/ui/theme";

/** What the copied value is called, as the label above it names it. */
const NOUNS = {
  reference: { the: "Referenca", it: "referencën" },
  number: { the: "Numri", it: "numrin" },
} as const;

/**
 * A reference with a control that copies it. The result is said in words under it and
 * announced; when the clipboard refuses, the value can still be copied by holding it.
 */
export function CopyReference({
  reference,
  label,
  hint,
  noun = "reference",
}: {
  reference: string;
  label: string;
  hint?: string;
  noun?: keyof typeof NOUNS;
}) {
  const { colors } = useTheme();
  const [state, setState] = useState<"idle" | "copied" | "manual">("idle");
  const word = NOUNS[noun];

  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(() => setState("idle"), 4000);
    return () => clearTimeout(timer);
  }, [state]);

  async function copy() {
    try {
      const copied = await Clipboard.setStringAsync(reference);
      if (copied === false) throw new Error("not copied");
      setState("copied");
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      AccessibilityInfo.announceForAccessibility(`${word.the} u kopjua.`);
    } catch {
      setState("manual");
    }
  }

  const note =
    state === "copied"
      ? `${word.the} u kopjua.`
      : state === "manual"
        ? `Kopjimi automatik nuk u lejua. Mbaje të shtypur ${word.it} për ta kopjuar me dorë.`
        : hint;

  return (
    <View
      style={{
        gap: 6,
        padding: space.md,
        borderRadius: radius.lg,
        borderWidth: 1,
        borderColor: colors.line,
        backgroundColor: colors.raised,
      }}
    >
      <T variant="caption" ink="muted" style={{ textTransform: "uppercase" }}>
        {label}
      </T>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <T variant="heading" selectable style={{ flex: 1, letterSpacing: 0.4 }}>
          {reference}
        </T>
        <Button
          kind="secondary"
          compact
          icon={state === "copied" ? "check" : "copy"}
          label={state === "copied" ? "U kopjua" : "Kopjo"}
          accessibilityHint={`Kopjon ${word.it} ${reference}`}
          onPress={() => void copy()}
        />
      </View>
      {note ? (
        <T variant="small" ink={state === "copied" ? "success" : "muted"}>
          {note}
        </T>
      ) : null}
    </View>
  );
}

/**
 * One card for every account that does not get the wizard: just submitted, already
 * applied, already a member or waiting for an activation decision. The actions are the
 * screen's own, given as children.
 */
export function StatusCard({
  kind,
  reference,
  referenceLabel = "Referenca e aplikimit",
  status,
  reason = null,
  decidedAt = null,
  children,
}: {
  kind: StatusKind;
  reference?: string;
  referenceLabel?: string;
  /** Stored status of an existing application, named in Albanian after the text. */
  status?: string;
  /** What the reviewer wrote with the decision; shown where the person has to act on it. */
  reason?: string | null;
  decidedAt?: number | null;
  children?: ReactNode;
}) {
  const { colors } = useTheme();
  const view = STATUS_VIEWS[kind];
  const tone = toneColors(colors, view.tone);
  const heading = reason ? reasonLabel(kind) : null;
  return (
    <Card padded={false}>
      <Art name={view.art} aspectRatio={2} rounded={0} />
      <View style={{ padding: space.lg, gap: space.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <View
            style={{
              width: 30,
              height: 30,
              borderRadius: 15,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: tone.surface,
              borderColor: tone.line,
              borderWidth: 1,
            }}
          >
            <Icon name={view.mark} size={16} color={tone.ink} strokeWidth={2.25} />
          </View>
          <T variant="caption" ink="muted" style={{ textTransform: "uppercase", flex: 1 }}>
            {view.kicker}
          </T>
        </View>
        <T variant="title">{view.title}</T>
        <T ink="muted">
          {view.body}
          {kind === "duplicate" ? ` Statusi i tij: ${applicationStatusName(status)}.` : ""}
        </T>
        {heading && reason ? (
          <View
            style={{
              gap: 4,
              padding: space.md,
              borderRadius: radius.lg,
              backgroundColor: tone.surface,
              borderColor: tone.line,
              borderWidth: 1,
            }}
          >
            <T variant="smallStrong" style={{ color: tone.ink }}>
              {decidedAt ? `${heading} · ${formatDate(decidedAt)}` : heading}
            </T>
            <T variant="body" selectable>
              {reason}
            </T>
          </View>
        ) : null}
        {reference ? (
          <CopyReference
            reference={reference}
            label={referenceLabel}
            noun={kind === "linked" ? "number" : "reference"}
            hint="E gjen gjithmonë edhe te «Aplikimi yt». Përmende kur i shkruan ekipit të anëtarësimit."
          />
        ) : null}
        {children ? <View style={{ gap: space.sm }}>{children}</View> : null}
      </View>
    </Card>
  );
}

/** What happens to an application once it is sent; order is shown by position alone. */
export function NextSteps() {
  return (
    <Card>
      <T variant="heading" accessibilityRole="header">
        Çfarë ndodh tani
      </T>
      <Row icon="inbox" title="Radha e Qendrës" subtitle="Aplikimi hyn në radhën e Qendrës që zgjodhe." />
      <Row
        icon="user"
        title="Shqyrtim nga një person"
        subtitle="Vendimin dhe arsyen e tij i shënon një person i autorizuar."
      />
      <Row icon="bell" title="Njoftim në portal" subtitle="Statusi i ri shfaqet në llogarinë tënde." />
      <T variant="small" ink="muted">
        Mjedis QA: të dhënat e testimit nuk përbëjnë kërkesë zyrtare anëtarësimi.
      </T>
    </Card>
  );
}
