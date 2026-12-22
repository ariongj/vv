// A new request to the privacy team, as a sheet: the kind of request, the text with
// the website's limits, what happens next, then a confirmation with the reference
// and the date by which the team answers. The text lives only in this screen;
// leaving with something written asks first.

import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams, usePreventRemove } from "expo-router";
import { useRef, useState } from "react";
import { type TextInputInstance, View } from "react-native";

import { errorText, isOpenPrivacyRequest, PortalError } from "@/app/portal/portal-data";
import { formatDate, formatNumber } from "@/lib/format";

import { RequestGlyph } from "~/components/requests-card";
import { usePortal } from "~/lib/portal";
import {
  DETAILS_MAX,
  DETAILS_MIN,
  isRequestType,
  needsDetails,
  offeredActions,
  OPEN_REQUEST_LIMIT,
  PHONE_CORRECTION,
  PRIVACY_ANSWER_DAYS,
  REQUEST_FORMS,
  type RequestType,
  showRequestsTab,
} from "~/lib/requests-words";
import { Icon } from "~/ui/Icon";
import { Button, Card, Check, Fact, Field, Loading, Notice, Radio, Screen, Section, T } from "~/ui/kit";
import { QaBanner } from "~/ui/QaBanner";
import { radius, space, useTheme } from "~/ui/theme";
import { ask } from "~/ui/ask";

type Saved = { reference: string; existing: boolean; dueAt: number | null; withText: boolean };

const first = (value: string | string[] | undefined) => (Array.isArray(value) ? value[0] : value);

export default function NewRequest() {
  const params = useLocalSearchParams<{ type?: string | string[]; template?: string | string[] }>();
  const { data, loading, act } = usePortal();
  const offered = offeredActions(Boolean(data.account));
  const asked = first(params.type);
  // The profile prepares the start of a sentence for a wrong or missing phone number.
  const [template] = useState(() =>
    asked === "correction" && first(params.template) === "phone" ? PHONE_CORRECTION : "",
  );
  const [chosen, setType] = useState<RequestType | null>(() => (isRequestType(asked) ? asked : null));
  // Correcting or withdrawing is offered only with an application; a kind not offered counts as not chosen.
  const type = chosen && offered.some((action) => action.type === chosen) ? chosen : null;
  const [details, setDetails] = useState(template);
  const [understood, setUnderstood] = useState(false);
  const [detailsError, setDetailsError] = useState("");
  const [consentError, setConsentError] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<Saved | null>(null);
  const [leaving, setLeaving] = useState(false);
  const sending = useRef(false);
  const field = useRef<TextInputInstance>(null);

  const written = details.trim().length > 0 && details.trim() !== template.trim();
  usePreventRemove(written && !saved && !leaving, ({ repeat }) => {
    ask(
      "Ta lësh kërkesën pa e dërguar?",
      "Teksti që ke shkruar nuk ruhet.",
      { cancel: "Vazhdo të shkruash", confirm: "Lëre", destructive: true },
      () => {
        setLeaving(true);
        repeat();
      },
    );
  });

  if (loading) return <Loading />;
  if (saved) return <Sent saved={saved} />;

  const form = type ? REQUEST_FORMS[type] : null;
  const required = type ? needsDetails(type) : false;
  const atLimit =
    data.privacyRequests.filter((request) => isOpenPrivacyRequest(request.status)).length >=
    OPEN_REQUEST_LIMIT;

  async function submit() {
    if (sending.current || !type) return;
    const text = details.trim();
    setProblem(null);
    const wrong =
      template.trim() && text === template.trim()
        ? "Plotëso fjalinë e nisur me të dhënat që kërkohen, para se ta dërgosh."
        : required && text.length < DETAILS_MIN
          ? `Përshkruaj kërkesën me të paktën ${DETAILS_MIN} shenja.`
          : text.length > DETAILS_MAX
            ? `Përshkrimi mund të ketë më së shumti ${formatNumber(DETAILS_MAX)} shenja.`
            : "";
    const missingConsent =
      type === "withdrawal" && !understood ? "Shëno që e kupton çfarë nis kjo kërkesë." : "";
    setDetailsError(wrong);
    setConsentError(missingConsent);
    if (wrong || missingConsent) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
      if (wrong) field.current?.focus();
      return;
    }
    sending.current = true;
    setBusy(true);
    try {
      const result = await act({ action: "create_privacy_request", requestType: type, details: text });
      if (typeof result.reference !== "string")
        throw new PortalError("Mungon konfirmimi i kërkesës. Kontrollo listën para se të provosh sërish.");
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      setSaved({
        reference: result.reference,
        existing: result.existing === true,
        dueAt: typeof result.dueAt === "number" ? result.dueAt : null,
        withText: text.length > 0,
      });
    } catch (caught) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
      const fallback = "Kërkesa nuk u dërgua. Teksti yt mbetet këtu; provo përsëri.";
      if (caught instanceof PortalError && caught.field === "details") {
        setDetailsError(errorText(caught, fallback));
        field.current?.focus();
      } else setProblem(errorText(caught, fallback));
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  return (
    <Screen keyboard>
      <QaBanner />
      <Section title="Lloji i kërkesës">
        <View accessibilityRole="radiogroup" accessibilityLabel="Lloji i kërkesës" style={{ gap: space.sm }}>
          {offered.map((action) => (
            <Radio
              key={action.type}
              label={action.title}
              hint={action.hint}
              selected={type === action.type}
              onPress={() => {
                if (type !== action.type) void Haptics.selectionAsync().catch(() => undefined);
                setType(action.type);
                setDetailsError("");
                setConsentError("");
                setProblem(null);
              }}
            />
          ))}
        </View>
      </Section>

      {atLimit ? (
        <Notice
          tone="warning"
          title={`Ke ${OPEN_REQUEST_LIMIT} kërkesa në shqyrtim, sa lejohen njëkohësisht.`}
          body="Një kërkesë e re hapet sapo ekipi t’i përgjigjet njërës prej tyre."
        />
      ) : null}

      {type && form ? (
        <Card style={{ gap: space.md }}>
          <View style={{ gap: space.xs }}>
            <T variant="heading" accessibilityRole="header">
              {form.title}
            </T>
            <T variant="small" ink="muted">
              {form.lead}
            </T>
          </View>
          <Field
            ref={field}
            label={required ? form.label : `${form.label} (opsionale)`}
            hint={`${formatNumber(details.length)} nga ${formatNumber(DETAILS_MAX)} shenja. Përdor vetëm të dhëna testimi; mos shkruaj fjalëkalime ose numra dokumentesh.`}
            error={detailsError}
            value={details}
            onChangeText={(text) => {
              setDetails(text);
              if (detailsError) setDetailsError("");
            }}
            placeholder={form.placeholder}
            multiline
            maxLength={DETAILS_MAX}
            editable={!busy}
            autoCapitalize="sentences"
          />
          {type === "withdrawal" ? (
            <Check
              label="E kuptoj që kjo kërkesë nis tërheqjen time nga anëtarësimi."
              hint="Mund ta ndalësh duke i shkruar ekipit para se të marrësh përgjigje."
              checked={understood}
              error={consentError}
              onChange={(checked) => {
                setUnderstood(checked);
                if (consentError) setConsentError("");
              }}
            />
          ) : null}
        </Card>
      ) : (
        <T variant="small" ink="muted">
          Zgjidh llojin e kërkesës për të vazhduar.
        </T>
      )}

      {problem ? <Notice tone="accent" title="Kërkesa nuk u dërgua" body={problem} /> : null}

      <View style={{ gap: space.sm }}>
        {type && form ? (
          <Button
            label={busy ? "Duke dërguar…" : form.send}
            icon="send"
            busy={busy}
            onPress={() => void submit()}
          />
        ) : null}
        <Button label="Anulo" kind="secondary" disabled={busy} onPress={() => router.back()} />
      </View>

      <WhatNext />
    </Screen>
  );
}

/** The website's note beside the form: who reads the request and what the member gets. */
function WhatNext() {
  const { colors } = useTheme();
  const points = [
    "Merr një referencë që ruhet në llogarinë tënde.",
    `Ekipi i privatësisë përgjigjet brenda ${PRIVACY_ANSWER_DAYS} ditësh.`,
    "Statusin e ndjek te «Kërkesat e mia», pa e dërguar kërkesën sërish.",
  ];
  return (
    <Card style={{ backgroundColor: colors.raised, gap: space.md }}>
      <View style={{ gap: 2 }}>
        <T variant="caption" ink="muted" style={{ textTransform: "uppercase" }}>
          Çfarë ndodh më pas
        </T>
        <T variant="heading" accessibilityRole="header">
          Çdo kërkesë e shqyrton një person.
        </T>
      </View>
      <View style={{ gap: space.sm }}>
        {points.map((point) => (
          <View key={point} style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-start" }}>
            <Icon name="check" size={18} color={colors.successInk} />
            <T variant="small" style={{ flex: 1 }}>
              {point}
            </T>
          </View>
        ))}
      </View>
      <View style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-start" }}>
        <Icon name="shield" size={18} color={colors.warningInk} />
        <T variant="small" ink="muted" style={{ flex: 1 }}>
          Mjedis testimi: kjo nuk është procedurë zyrtare dhe përdor vetëm të dhëna fiktive.
        </T>
      </View>
    </Card>
  );
}

/** The confirmation: the reference to keep and when the answer is due. */
function Sent({ saved }: { saved: Saved }) {
  const { colors } = useTheme();
  const received = saved.existing
    ? "Nuk u hap një kërkesë e dytë; vlen ajo që ke dërguar më parë, me të njëjtën referencë."
    : saved.withText
      ? "Ekipi i privatësisë e ka marrë kërkesën bashkë me përshkrimin tënd."
      : "Ekipi i privatësisë e ka marrë kërkesën.";
  const due = saved.dueAt
    ? `Përgjigjja pritet deri më ${formatDate(saved.dueAt)}.`
    : `Përgjigjja pritet brenda ${PRIVACY_ANSWER_DAYS} ditësh.`;
  return (
    <Screen>
      <QaBanner />
      <Card style={{ alignItems: "center", gap: space.md, paddingVertical: space.xl }}>
        <View
          style={{
            width: 64,
            height: 64,
            borderRadius: 32,
            backgroundColor: colors.successSurface,
            borderColor: colors.successLine,
            borderWidth: 1,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Icon name="check" size={32} color={colors.successInk} strokeWidth={2.4} />
        </View>
        <T variant="title" style={{ textAlign: "center" }} accessibilityRole="header">
          {saved.existing ? "Kjo kërkesë ishte dërguar tashmë." : "Kërkesa u dërgua."}
        </T>
        <T ink="muted" style={{ textAlign: "center" }}>
          {received} {due} Statusin, afatin dhe përgjigjen e ekipit i ndjek te «Kërkesat e mia».
        </T>
        <View
          style={{
            alignSelf: "stretch",
            flexDirection: "row",
            flexWrap: "wrap",
            justifyContent: "center",
            columnGap: space.xl,
            rowGap: space.md,
            padding: space.md,
            borderRadius: radius.lg,
            backgroundColor: colors.raised,
          }}
        >
          <Fact label="Referenca" value={saved.reference} selectable />
          {saved.dueAt ? <Fact label="Përgjigjja pritet deri më" value={formatDate(saved.dueAt)} /> : null}
        </View>
      </Card>
      <Button label="Shiko kërkesat e mia" icon="inbox" onPress={showRequestsTab} />
      <View
        style={{ flexDirection: "row", gap: space.md, alignItems: "center", paddingHorizontal: space.xs }}
      >
        <RequestGlyph name="bell" tone="neutral" size={32} />
        <T variant="small" ink="muted" style={{ flex: 1 }}>
          Kur ekipi përgjigjet, merr një njoftim dhe përgjigjen e gjen te kërkesa.
        </T>
      </View>
    </Screen>
  );
}
