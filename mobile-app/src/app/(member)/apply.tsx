// The application for membership, as a full screen over the app: the website's wizard
// (app/apliko/ApplicationWizard.tsx) one step at a time, its review, and the
// confirmation with the reference. The steps, their checks and the request come from
// the shared model; the answers live only in this screen's state, and closing asks
// before they are thrown away. An account that already applied, is linked to a
// membership or waits for an activation decision is told where it stands instead.

import * as Haptics from "expo-haptics";
import { router, Stack, usePreventRemove } from "expo-router";
import { type Ref, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Platform,
  Pressable,
  type ScrollViewInstance,
  View,
  type ViewInstance,
} from "react-native";

import {
  applicationPayload,
  DECLARATIONS_INDEX,
  type FieldKey,
  firstIncompleteStep,
  type FormState,
  initialForm,
  locateServerField,
  namesFromDisplayName,
  type Problem,
  REVIEW_INDEX,
  type StepId,
  STEPS,
  stepIndexOf,
  stepProblems,
} from "@/app/apliko/wizard-model";
import { PortalError } from "@/app/portal/portal-data";
import { pointsForMunicipality } from "@/lib/organization";

import { NextSteps, StatusCard } from "~/components/apply-parts";
import {
  AccountLine,
  CenterStep,
  ChannelsStep,
  ContributionStep,
  createAnchors,
  DeclarationsStep,
  type Errors,
  PersonalStep,
  ReviewStep,
  STEP_ICONS,
  StepProgress,
} from "~/components/apply-steps";
import { decisionOf, kindForApplicationStatus, type StatusKind } from "~/lib/apply-status";
import { usePortal } from "~/lib/portal";
import { useAccount } from "~/lib/session";
import { Icon } from "~/ui/Icon";
import { Button, Loading, Notice, Screen, T } from "~/ui/kit";
import { QaBanner } from "~/ui/QaBanner";
import { space, useTheme } from "~/ui/theme";
import { ask } from "~/ui/ask";

/** A tap that arrives this soon after a step appeared belongs to the step before it. */
const STEP_SETTLE_MS = 500;

type Failure = {
  kind: "network" | "unreadable" | "member" | "activation" | "refused";
  title: string;
  message: string;
};

type Result = { reference: string; existing: boolean; status?: string };

/** Changing an answer clears the messages that were about it (as app/apliko/ApplicationWizard.tsx does). */
const CLEARS: Partial<Record<keyof FormState, FieldKey[]>> = {
  birthDay: ["birthDay", "birthMonth", "birthYear"],
  birthMonth: ["birthDay", "birthMonth", "birthYear"],
  birthYear: ["birthDay", "birthMonth", "birthYear"],
  municipality: ["municipality", "pointId"],
  channels: ["phone"],
  amount: ["amount", "custom"],
  cadence: ["amount", "custom"],
  custom: ["amount", "custom"],
};

const FAILURES: Record<"network" | "unreadable", Failure> = {
  network: {
    kind: "network",
    title: "Lidhja me serverin dështoi.",
    message:
      "Aplikimi nuk u dërgua. Përgjigjet e tua janë ende këtu: kontrollo lidhjen me internetin dhe provo përsëri.",
  },
  unreadable: {
    kind: "unreadable",
    title: "Shërbimi nuk u përgjigj si duhet.",
    message: "Aplikimi nuk u dërgua. Përgjigjet e tua janë ende këtu: provo përsëri pas pak.",
  },
};

const haptic = (type: Haptics.NotificationFeedbackType) =>
  void Haptics.notificationAsync(type).catch(() => undefined);

/** Back to the summary, under the modal. */
function toSummary() {
  router.dismissTo("/");
}

/** To the application's own screen: the one under the modal when there is one, else in place of it. */
function toApplication() {
  router.dismissTo("/application");
}

function close() {
  if (router.canGoBack()) router.back();
  else router.replace("/");
}

function CloseButton() {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={close}
      accessibilityRole="button"
      accessibilityLabel="Mbyll"
      hitSlop={12}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        paddingRight: space.sm,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Icon name="close" size={22} color={colors.accentInk} />
      <T variant="bodyStrong" ink="accent">
        Mbyll
      </T>
    </Pressable>
  );
}

export default function Apply() {
  const account = useAccount();
  const { data, loading, act } = usePortal();

  const [start] = useState<FormState>(() => ({
    ...initialForm,
    ...namesFromDisplayName(account.displayName),
  }));
  const [form, setForm] = useState<FormState>(start);
  const [stepIndex, setStepIndex] = useState(0);
  const [returnToReview, setReturnToReview] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [attempt, setAttempt] = useState<{ field: FieldKey; turn: number } | null>(null);
  const [failure, setFailure] = useState<Failure | null>(null);
  const [savedNote, setSavedNote] = useState("");
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [discarded, setDiscarded] = useState(false);
  const [anchors] = useState(createAnchors);

  const scroll = useRef<ScrollViewInstance>(null);
  const heading = useRef<ViewInstance>(null);
  const stepShownAt = useRef(0);
  const sendingRef = useRef(false);

  const step = STEPS[stepIndex];
  const isReview = stepIndex === REVIEW_INDEX;

  // One road into membership per account: whoever already applied, is linked to a
  // membership or waits for an activation decision sees where they stand.
  const record = data.account;
  const pendingActivation = data.activation?.status === "human_review" ? data.activation : null;
  const standing: {
    kind: StatusKind;
    reference: string;
    referenceLabel: string;
    reason?: string | null;
    decidedAt?: number | null;
  } | null = record
    ? {
        kind: kindForApplicationStatus(record.status),
        reference: record.reference_number,
        referenceLabel: record.status === "active" ? "Numri i anëtarit" : "Referenca e aplikimit",
        ...decisionOf(record.status, data.applicationHistory),
      }
    : pendingActivation
      ? {
          kind: "activation_pending",
          reference: pendingActivation.reference_number,
          referenceLabel: "Referenca e kërkesës",
        }
      : null;

  // While sending, the re-read data already holds the new application; the wizard stays until its confirmation.
  const wizard = !result && !loading && (!standing || sending);
  const dirty = stepIndex > 0 || JSON.stringify(form) !== JSON.stringify(start);

  // Closing the wizard, by its button or the phone's back gesture, asks before the answers go.
  const allowLeave = usePreventRemove(!discarded && wizard && (dirty || sending), ({ repeat }) => {
    if (sendingRef.current) return;
    ask(
      "Ta mbyllësh aplikimin?",
      "Përgjigjet nuk ruhen në pajisje: nëse e mbyll tani, humbin dhe aplikimi nuk dërgohet.",
      { cancel: "Vazhdo plotësimin", confirm: "Mbyll pa dërguar", destructive: true },
      () => {
        setDiscarded(true);
        repeat();
      },
    );
  });

  /** Leaves on purpose, where the server said the answers cannot be sent from this account. */
  function leave(go: () => void) {
    setDiscarded(true);
    allowLeave();
    go();
  }

  /* A step that appears starts at its top, with the screen reader on its heading. */
  useEffect(() => {
    stepShownAt.current = Date.now();
    scroll.current?.scrollTo({ y: 0, animated: false });
    const target = heading.current;
    // The web build of the app has no such event; the browser keeps its own focus.
    if (target && Platform.OS !== "web") AccessibilityInfo.sendAccessibilityEvent(target, "focus");
  }, [stepIndex]);

  /* Every failed attempt, also a repeated one, brings the first problem into view. */
  useEffect(() => {
    if (!attempt) return;
    const timer = setTimeout(() => {
      const target = anchors.get(attempt.field);
      const content = scroll.current?.getInnerViewRef();
      if (!target || !content) return;
      target.measureLayout(content, (_left, top) =>
        scroll.current?.scrollTo({ y: Math.max(0, top - space.lg), animated: true }),
      );
    }, 60);
    return () => clearTimeout(timer);
  }, [anchors, attempt]);

  /* The confirmation starts at its top. */
  useEffect(() => {
    if (result) scroll.current?.scrollTo({ y: 0, animated: false });
  }, [result]);

  function update<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((current) =>
      key === "municipality"
        ? {
            ...current,
            municipality: String(value),
            // A point of the old municipality does not belong to the new one; the person picks again.
            pointId: pointsForMunicipality(String(value)).some((point) => point.id === current.pointId)
              ? current.pointId
              : "",
          }
        : { ...current, [key]: value },
    );
    setErrors((current) => {
      const cleared = (CLEARS[key] ?? [key as FieldKey]).filter((field) => current[field]);
      if (!cleared.length) return current;
      const remaining = { ...current };
      for (const field of cleared) delete remaining[field];
      return remaining;
    });
    setFailure(null);
  }

  function showStep(target: number, note = "") {
    setErrors({});
    setAttempt(null);
    setFailure(null);
    setSavedNote(note);
    if (note) AccessibilityInfo.announceForAccessibility(note);
    setStepIndex(target);
  }

  function showProblems(found: Problem[]) {
    setErrors(Object.fromEntries(found.map((problem) => [problem.field, problem.message])));
    setSavedNote("");
    setAttempt((current) => ({ field: found[0].field, turn: (current?.turn ?? 0) + 1 }));
    haptic(Haptics.NotificationFeedbackType.Warning);
    AccessibilityInfo.announceForAccessibility(`Kontrollo fushat e shënuara. ${found[0].message}`);
  }

  const settled = () => Date.now() - stepShownAt.current > STEP_SETTLE_MS;

  /* Opens a step. Moving forward never skips a step that still has a problem. */
  function open(target: number, note = "") {
    if (sendingRef.current) return;
    for (let position = stepIndex; position < target; position += 1) {
      const found = stepProblems(STEPS[position].id, form);
      if (!found.length) continue;
      if (position !== stepIndex) showStep(position);
      showProblems(found);
      return;
    }
    setReturnToReview(false);
    showStep(target, note);
  }

  function next() {
    if (!settled() || isReview) return;
    open(returnToReview ? REVIEW_INDEX : stepIndex + 1, step.saved);
  }

  function back() {
    if (!settled() || sendingRef.current || stepIndex === 0) return;
    setReturnToReview(false);
    showStep(stepIndex - 1);
  }

  function editFromReview(id: StepId) {
    if (!settled() || sendingRef.current) return;
    setReturnToReview(true);
    showStep(stepIndexOf(id));
  }

  function refuse(caught: unknown) {
    if (!(caught instanceof PortalError)) return setFailure(FAILURES.unreadable);
    // No answer arrived: the connection failed or the server was too slow.
    if (caught.status === 0) return setFailure(FAILURES.network);
    if (caught.signedOut)
      return setFailure({ kind: "refused", title: "Seanca ka skaduar.", message: caught.message });
    if (caught.code === "already_member")
      return setFailure({
        kind: "member",
        title: "Kjo llogari është tashmë anëtare.",
        message: caught.message,
      });
    if (caught.code === "activation_pending")
      return setFailure({
        kind: "activation",
        title: "Kjo llogari ka një kërkesë aktivizimi në verifikim.",
        message: caught.message,
      });
    if (typeof caught.details.error !== "string") return setFailure(FAILURES.unreadable);
    const located = locateServerField(caught.field, form);
    if (located) {
      if (located.index !== stepIndex) {
        setReturnToReview(true);
        showStep(located.index);
      }
      showProblems([{ field: located.field, message: caught.message }]);
      return;
    }
    setFailure({ kind: "refused", title: "Aplikimi nuk u dërgua.", message: caught.message });
  }

  /* Sending happens only here: from the review, by its own button, once. */
  async function submit() {
    if (!isReview || !settled() || sendingRef.current) return;
    const incomplete = firstIncompleteStep(form);
    if (incomplete) {
      setReturnToReview(incomplete.index !== DECLARATIONS_INDEX);
      showStep(incomplete.index);
      showProblems(incomplete.problems);
      return;
    }
    sendingRef.current = true;
    setSending(true);
    setFailure(null);
    try {
      // The account's address lets the server refuse a session that changed meanwhile; without one it is left out.
      const body = { ...applicationPayload(form, account.email), accountEmail: account.email || undefined };
      const answer = await act<{ reference?: unknown; existing?: unknown; status?: unknown }>(body);
      if (typeof answer.reference !== "string") {
        setFailure(FAILURES.unreadable);
        haptic(Haptics.NotificationFeedbackType.Error);
        return;
      }
      haptic(Haptics.NotificationFeedbackType.Success);
      setResult({
        reference: answer.reference,
        existing: answer.existing === true,
        status: typeof answer.status === "string" ? answer.status : undefined,
      });
      AccessibilityInfo.announceForAccessibility(
        answer.existing === true ? "Ke tashmë një aplikim." : "Aplikimi yt u dorëzua.",
      );
    } catch (caught) {
      haptic(Haptics.NotificationFeedbackType.Error);
      refuse(caught);
    } finally {
      sendingRef.current = false;
      setSending(false);
    }
  }

  const header = (
    <Stack.Screen
      options={{
        title: result ? "Aplikimi u dorëzua" : standing && !sending ? "Aplikimi yt" : "Apliko për anëtarësi",
        headerLeft: () => <CloseButton />,
        gestureEnabled: false,
      }}
    />
  );

  if (result)
    return (
      <>
        {header}
        <Screen ref={scroll}>
          <QaBanner />
          <StatusCard
            kind={result.existing ? "duplicate" : "submitted"}
            reference={result.reference}
            status={result.status}
          >
            <Button label="Vazhdo në portal" icon="arrowRight" onPress={toSummary} />
            <Button kind="secondary" label="Shiko aplikimin" icon="clipboard" onPress={toApplication} />
          </StatusCard>
          {result.existing ? null : <NextSteps />}
        </Screen>
      </>
    );

  if (loading)
    return (
      <>
        {header}
        <Loading />
      </>
    );

  if (standing && !sending)
    return (
      <>
        {header}
        <Screen ref={scroll}>
          <QaBanner />
          <StatusCard
            kind={standing.kind}
            reference={standing.reference}
            referenceLabel={standing.referenceLabel}
            reason={standing.reason}
            decidedAt={standing.decidedAt}
          >
            <Button
              label={standing.kind === "activation_pending" ? "Shiko kërkesën" : "Shiko aplikimin"}
              icon="arrowRight"
              onPress={toApplication}
            />
            <Button kind="ghost" label="Kthehu te përmbledhja" onPress={toSummary} />
          </StatusCard>
        </Screen>
      </>
    );

  const primaryLabel = isReview
    ? sending
      ? "Duke dërguar…"
      : failure?.kind === "network" || failure?.kind === "unreadable"
        ? "Dërgo përsëri"
        : "Dorëzo aplikimin"
    : returnToReview
      ? "Kthehu te rishikimi"
      : "Vazhdo";

  return (
    <>
      {header}
      <Screen ref={scroll} keyboard>
        <View style={{ gap: space.md }}>
          <StepProgress stepIndex={stepIndex} />
          <StepHead
            headingRef={heading}
            stepId={step.id}
            label={step.label}
            description={step.description}
            savedNote={savedNote}
          />
        </View>

        {stepIndex === 0 ? (
          <>
            <QaBanner />
            <AccountLine displayName={account.displayName} email={account.email} />
          </>
        ) : null}

        {step.id === "personal" ? (
          <PersonalStep form={form} errors={errors} update={update} anchor={anchors.ref} />
        ) : null}
        {step.id === "center" ? (
          <CenterStep form={form} errors={errors} update={update} anchor={anchors.ref} />
        ) : null}
        {step.id === "channels" ? (
          <ChannelsStep form={form} errors={errors} update={update} anchor={anchors.ref} />
        ) : null}
        {step.id === "contribution" ? (
          <ContributionStep form={form} errors={errors} update={update} anchor={anchors.ref} />
        ) : null}
        {step.id === "declarations" ? (
          <DeclarationsStep form={form} errors={errors} update={update} anchor={anchors.ref} />
        ) : null}
        {isReview ? (
          <ReviewStep form={form} account={account} onEdit={editFromReview} disabled={sending} />
        ) : null}

        {failure ? (
          <Notice
            tone="accent"
            title={failure.title}
            body={failure.message}
            action={
              failure.kind === "member"
                ? { label: "Hap portalin", onPress: () => leave(toSummary) }
                : failure.kind === "activation"
                  ? { label: "Shiko kërkesën", onPress: () => leave(toApplication) }
                  : undefined
            }
          />
        ) : null}

        <View style={{ flexDirection: "row", gap: space.sm }}>
          {stepIndex > 0 ? (
            <Button kind="secondary" label="Kthehu" onPress={back} disabled={sending} style={{ flex: 1 }} />
          ) : null}
          <Button
            label={primaryLabel}
            icon={isReview ? "send" : "arrowRight"}
            busy={sending}
            onPress={isReview ? () => void submit() : next}
            accessibilityHint={isReview ? "Dërgon aplikimin te Qendra e zgjedhur" : undefined}
            style={{ flex: 2 }}
          />
        </View>
      </Screen>
    </>
  );
}

/** The step's icon, its name as the heading and what it asks; a saved note replaces the kicker. */
function StepHead({
  headingRef,
  stepId,
  label,
  description,
  savedNote,
}: {
  headingRef: Ref<ViewInstance>;
  stepId: StepId;
  label: string;
  description: string;
  savedNote: string;
}) {
  const { colors } = useTheme();
  return (
    <View style={{ gap: space.sm }}>
      {savedNote ? (
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Icon name="check" size={16} color={colors.successInk} strokeWidth={2.25} />
          <T variant="smallStrong" ink="success" style={{ flex: 1 }}>
            {savedNote}
          </T>
        </View>
      ) : (
        <T variant="caption" ink="muted" style={{ textTransform: "uppercase" }}>
          Aplikim për anëtarësim
        </T>
      )}
      <View
        ref={headingRef}
        accessible
        accessibilityRole="header"
        accessibilityLabel={label}
        style={{ flexDirection: "row", alignItems: "center", gap: space.md }}
      >
        <View
          style={{
            width: 44,
            height: 44,
            borderRadius: 22,
            backgroundColor: colors.softAccent,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name={STEP_ICONS[stepId]} size={22} color={colors.accentInk} />
        </View>
        <T variant="title" style={{ flex: 1 }}>
          {label}
        </T>
      </View>
      <T ink="muted">{description}</T>
    </View>
  );
}
