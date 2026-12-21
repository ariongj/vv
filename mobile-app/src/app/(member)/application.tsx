// «Aplikimi yt»: where the application stands, its history as a timeline with the
// team's notes, the request to link an existing membership if there is one, and, while
// the team waits for more information, the answer to it. Ported from the portal's home
// (ApplicationStatus, ActivationStatus and InformationAnswer in app/portal/Home.tsx).
// An account without an application is invited to apply.

import * as Haptics from "expo-haptics";
import * as WebBrowser from "expo-web-browser";
import { router } from "expo-router";
import { type ReactNode, useRef, useState } from "react";
import { type TextInputInstance, View } from "react-native";

import {
  type ActivationRequest,
  type ApplicationHistory,
  applicationState,
  isActiveStatus,
  isPendingStatus,
  type MemberAccount,
  PortalError,
} from "@/app/portal/portal-data";
import { formatDate, formatDateTime, formatNumber } from "@/lib/format";
import { organizationUnit } from "@/lib/organization";

import { CopyReference } from "~/components/apply-parts";
import { webUrl } from "~/lib/api";
import { usePortal } from "~/lib/portal";
import { useAccount } from "~/lib/session";
import { Art } from "~/ui/Art";
import { Badge, Button, Card, Fact, Failed, Field, Loading, Notice, Screen, Section, T } from "~/ui/kit";
import { QaBanner } from "~/ui/QaBanner";
import { radius, space, toneColors, useTheme } from "~/ui/theme";

/** The length the data API accepts for an answer to a request for information (as app/portal/Home.tsx). */
const ANSWER_MIN = 10;
const ANSWER_MAX = 2000;

const openWeb = (path: string) => void WebBrowser.openBrowserAsync(webUrl(path)).catch(() => undefined);

export default function ApplicationScreen() {
  const account = useAccount();
  const { data, loading, error, refresh, refreshing } = usePortal();
  // Set once an answer is stored; the screen then says so where the form was.
  const [answered, setAnswered] = useState<"sent" | "existing" | null>(null);

  if (loading) return <Loading />;
  if (error && !data.account && !data.activation)
    return <Failed message={error.message} onRetry={() => void refresh()} />;

  const { account: record, applicationHistory: history, activation } = data;
  // A request to link an existing membership comes first while a person checks it, and once it is refused for an
  // account with nothing else: the way forward is that request, not a new application.
  const activationFirst = Boolean(
    activation && (activation.status === "human_review" || (!record && activation.status === "rejected")),
  );

  return (
    <Screen refreshing={refreshing} onRefresh={() => void refresh()} keyboard>
      <QaBanner />
      {error ? <Notice tone="warning" title="Të dhënat nuk u rifreskuan" body={error.message} /> : null}
      {activation && activationFirst ? <Activation activation={activation} email={account.email} /> : null}
      {record ? (
        <Tracker
          record={record}
          history={history}
          answered={answered}
          onAnswered={(outcome) => setAnswered(outcome)}
        />
      ) : activationFirst ? null : (
        <Invitation email={account.email} />
      )}
      {activation && !activationFirst ? <Activation activation={activation} email={account.email} /> : null}
    </Screen>
  );
}

/** No application yet: what applying means, and the way to the wizard. */
function Invitation({ email }: { email: string }) {
  return (
    <Card padded={false}>
      <Art name="aplikimi" aspectRatio={2} rounded={0} />
      <View style={{ padding: space.lg, gap: space.md }}>
        <T variant="caption" ink="muted" style={{ textTransform: "uppercase" }}>
          Anëtarësimi
        </T>
        <T variant="title">Kjo llogari nuk ka ende një aplikim për anëtarësim.</T>
        <T ink="muted">
          Plotëso aplikimin për t’u bërë anëtar. Pasi ta dorëzosh, këtu ndjek ecurinë e tij dhe lexon vendimin
          e administratës.
        </T>
        <Button label="Fillo aplikimin" icon="arrowRight" onPress={() => router.push("/apply")} />
        <Button
          kind="ghost"
          label="Jam anëtar: lidhe anëtarësinë time"
          icon="key"
          accessibilityHint="Hapet në shfletues"
          onPress={() => openWeb("/aktivizo")}
        />
        {email ? (
          <T variant="small" ink="muted">
            Je kyçur si {email}.
          </T>
        ) : null}
      </View>
    </Card>
  );
}

function headingFor(status: string) {
  if (status === "additional_information_requested")
    return "Administrata kërkon të dhëna shtesë për aplikimin tënd.";
  if (isPendingStatus(status)) return "Aplikimi yt është në shqyrtim.";
  if (status === "active") return "Je anëtar: anëtarësia është e lidhur.";
  if (status === "approved") return "Je anëtar aktiv.";
  if (status === "declined") return "Aplikimi yt nuk u aprovua.";
  if (status === "suspended") return "Anëtarësia jote është pezulluar.";
  if (status === "withdrawn") return "Aplikimi yt është tërhequr.";
  return "Anëtarësia jote nuk është aktive.";
}

function nextFor(status: string) {
  if (status === "additional_information_requested")
    return "Lexo shënimin e administratës dhe shkruaj përgjigjen më poshtë. Sapo ta dërgosh, aplikimi kthehet te personi që e shqyrton.";
  if (isPendingStatus(status))
    return "Aplikimin e shqyrton një person i administratës, jo një sistem automatik. Sapo të merret vendimi, merr njoftim këtu dhe portali hapet vetë.";
  if (status === "active")
    return "Kjo llogari është lidhur me një anëtarësi ekzistuese, ndaj nuk nevojitet aplikim.";
  if (status === "approved")
    return "Aplikimi yt u miratua. Në portal gjen Qendrën, ngjarjet dhe votimet e tua.";
  return "Arsyen e gjen te shënimi i administratës më poshtë. Për çdo paqartësi mund t’i shkruash ekipit.";
}

/** Where the application stands, its history and, when the team asks, the answer to it. */
function Tracker({
  record,
  history,
  answered,
  onAnswered,
}: {
  record: MemberAccount;
  history: ApplicationHistory[];
  answered: "sent" | "existing" | null;
  onAnswered: (outcome: "sent" | "existing") => void;
}) {
  const state = applicationState(record.status);
  const pending = isPendingStatus(record.status);
  const member = isActiveStatus(record.status);
  const linked = record.status === "active";
  const needsInformation = record.status === "additional_information_requested";
  const center = record.assigned_center_id ? organizationUnit(record.assigned_center_id)?.name : null;
  const point = record.assigned_point_id ? organizationUnit(record.assigned_point_id)?.name : null;
  // The latest request for information, whose note the answer replies to.
  const request = needsInformation
    ? history.find((entry) => entry.to_status === "additional_information_requested")
    : undefined;
  // A picture belongs to an application still on its way or accepted; a refusal or a suspension is said without one.
  const hopeful = pending || member;

  return (
    <>
      <Card padded={false}>
        {hopeful ? <Art name={member ? "mbremja" : "aplikimi"} aspectRatio={2.2} rounded={0} /> : null}
        <View style={{ padding: space.lg, gap: space.md }}>
          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: space.sm }}>
            <T variant="caption" ink="muted" style={{ textTransform: "uppercase" }}>
              {linked ? "Anëtarësia jote" : "Aplikimi yt"}
            </T>
            <Badge label={state.label} tone={state.tone} />
          </View>
          <T variant="title">{headingFor(record.status)}</T>
          <T ink="muted">{nextFor(record.status)}</T>
          <CopyReference
            reference={record.reference_number}
            label={linked ? "Numri i anëtarit" : "Referenca"}
            noun={linked ? "number" : "reference"}
            hint="Përmende kur i shkruan ekipit të anëtarësimit."
          />
          <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: space.md, columnGap: space.lg }}>
            {record.submitted_at ? (
              <Cell>
                <Fact
                  label={linked ? "Anëtar që nga" : "Dorëzuar më"}
                  value={formatDate(record.submitted_at)}
                />
              </Cell>
            ) : null}
            <Cell>
              <Fact label="Qendra" value={center ?? (record.municipality || "—")} />
            </Cell>
            {point ? (
              <Cell>
                <Fact label="Pika" value={point} />
              </Cell>
            ) : null}
            <Cell>
              <Fact label="Ndryshimi i fundit" value={formatDateTime(record.updated_at, "short")} />
            </Cell>
          </View>
        </View>
      </Card>

      {needsInformation ? (
        <InformationAnswer key={record.reference_number} request={request} onAnswered={onAnswered} />
      ) : answered && pending ? (
        <Notice
          tone="success"
          title={
            answered === "existing" ? "Kjo përgjigje ishte dërguar tashmë." : "Përgjigjja jote u dërgua."
          }
          body="Aplikimi u kthye te personi që e shqyrton; vendimin e merr këtu dhe në njoftime."
        />
      ) : null}

      {history.length ? (
        <Section title="Ecuria e aplikimit">
          <Timeline history={history} />
        </Section>
      ) : null}

      <View style={{ gap: space.sm }}>
        {needsInformation ? null : pending ? (
          <Button
            kind="secondary"
            label="Shiko njoftimet"
            icon="bell"
            onPress={() => router.push("/notifications")}
          />
        ) : member ? (
          <Button
            kind="secondary"
            label="Kartela e anëtarit"
            icon="idcard"
            onPress={() => router.push("/card")}
          />
        ) : (
          <Button
            label="Bëj një pyetje"
            icon="chat"
            onPress={() => router.push({ pathname: "/request/new", params: { type: "contact" } })}
          />
        )}
        <Button
          kind="ghost"
          label="Kontrollo të dhënat e profilit"
          icon="user"
          onPress={() => router.push("/profile")}
        />
      </View>
    </>
  );
}

function Cell({ children }: { children: ReactNode }) {
  return <View style={{ flexBasis: "44%", flexGrow: 1 }}>{children}</View>;
}

/** The history, newest first, as a line of markers; the newest is the state the application is in. */
function Timeline({ history }: { history: ApplicationHistory[] }) {
  const { colors } = useTheme();
  return (
    <Card>
      {history.map((entry, position) => {
        const current = position === 0;
        const last = position === history.length - 1;
        const state = applicationState(entry.to_status);
        const tone = toneColors(colors, state.tone);
        const when = formatDateTime(entry.created_at, "short");
        const note = entry.public_reason?.trim();
        return (
          <View
            key={entry.id}
            accessible
            accessibilityLabel={`${state.label}${current ? ", gjendja e tanishme" : ""}. ${when}.${note ? ` ${note}` : ""}`}
            style={{ flexDirection: "row", gap: space.md }}
          >
            <View style={{ width: 16, alignItems: "center" }}>
              <View
                style={{
                  marginTop: 5,
                  width: 14,
                  height: 14,
                  borderRadius: 7,
                  borderWidth: 2,
                  borderColor: current ? tone.line : colors.field,
                  backgroundColor: current ? tone.line : colors.surface,
                }}
              />
              {last ? null : (
                <View style={{ flex: 1, width: 2, marginTop: 4, backgroundColor: colors.line }} />
              )}
            </View>
            <View style={{ flex: 1, gap: 4, paddingBottom: last ? 0 : space.lg }}>
              <T variant="bodyStrong">{state.label}</T>
              <T variant="small" ink="muted">
                {when}
              </T>
              {note ? (
                <View style={{ backgroundColor: colors.raised, borderRadius: radius.md, padding: space.md }}>
                  <T variant="small" selectable>
                    {note}
                  </T>
                </View>
              ) : null}
            </View>
          </View>
        );
      })}
    </Card>
  );
}

/**
 * The applicant's answer to the team's request for information. It joins the
 * application's history and goes to the person reviewing it; it is never a privacy
 * request. The text is kept through every failure.
 */
function InformationAnswer({
  request,
  onAnswered,
}: {
  request?: ApplicationHistory;
  onAnswered: (outcome: "sent" | "existing") => void;
}) {
  const { act, refresh } = usePortal();
  const [details, setDetails] = useState("");
  const [error, setError] = useState("");
  const [problem, setProblem] = useState("");
  // The application stopped waiting for an answer in the meantime.
  const [stale, setStale] = useState(false);
  const [busy, setBusy] = useState(false);
  const [reloading, setReloading] = useState(false);
  const sending = useRef(false);
  const field = useRef<TextInputInstance>(null);
  const asked = request?.public_reason?.trim();

  function change(value: string) {
    setDetails(value);
    if (error) setError("");
  }

  function refuseHere(message: string) {
    setError(message);
    field.current?.focus();
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
  }

  async function submit() {
    if (sending.current) return;
    const text = details.trim();
    setProblem("");
    setStale(false);
    const found =
      text.length < ANSWER_MIN
        ? `Shkruaj përgjigjen me të paktën ${ANSWER_MIN} shenja.`
        : text.length > ANSWER_MAX
          ? `Përgjigjja mund të ketë më së shumti ${formatNumber(ANSWER_MAX)} shenja.`
          : "";
    if (found) return refuseHere(found);
    setError("");
    sending.current = true;
    setBusy(true);
    try {
      const answer = await act<{ status?: unknown; existing?: unknown }>({
        action: "answer_information_request",
        details: text,
      });
      const status = typeof answer.status === "string" ? answer.status : "under_local_review";
      if (status === "additional_information_requested") {
        // The text came back as already given while the application still waits: it is not this request's answer.
        refuseHere(
          "Këtë tekst e ke dërguar tashmë si përgjigje për një kërkesë të mëparshme. Shkruaj çfarë kërkon administrata tani.",
        );
        return;
      }
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      onAnswered(answer.existing === true ? "existing" : "sent");
    } catch (caught) {
      const fallback = "Përgjigjja nuk u dërgua. Teksti yt mbetet këtu; provo përsëri.";
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
      if (caught instanceof PortalError && caught.field === "details") refuseHere(caught.message);
      else if (caught instanceof PortalError && caught.status === 409) setStale(true);
      else setProblem(caught instanceof PortalError ? caught.message : fallback);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  async function showCurrentState() {
    setReloading(true);
    try {
      await refresh();
    } finally {
      setReloading(false);
    }
  }

  return (
    <Section title="Përgjigju administratës">
      {asked ? (
        <Notice
          tone="warning"
          icon="chat"
          title={request ? `Çfarë kërkon Qendra · ${formatDate(request.created_at)}` : "Çfarë kërkon Qendra"}
          body={asked}
        />
      ) : null}
      <Card style={{ gap: space.md }}>
        <Field
          ref={field}
          label="Të dhënat e kërkuara"
          hint={`${formatNumber(details.length)} nga ${formatNumber(ANSWER_MAX)} shenja. E lexon vetëm personi që shqyrton aplikimin. Përdor vetëm të dhëna testimi.`}
          value={details}
          onChangeText={change}
          error={error}
          multiline
          maxLength={ANSWER_MAX}
          autoCapitalize="sentences"
          editable={!busy}
        />
        {stale ? (
          <Notice
            tone="accent"
            title="Aplikimi yt nuk pret më të dhëna shtesë."
            body="Gjendja e tij ndryshoi ndërkohë, prandaj përgjigjja nuk u dërgua. Teksti yt mbetet këtu."
            action={{
              label: reloading ? "Duke lexuar…" : "Shiko gjendjen e tanishme",
              onPress: () => {
                if (!reloading) void showCurrentState();
              },
            }}
          />
        ) : null}
        {problem ? <Notice tone="accent" title="Përgjigjja nuk u dërgua." body={problem} /> : null}
        <Button
          label={busy ? "Duke dërguar…" : "Dërgo të dhënat e kërkuara"}
          icon="send"
          busy={busy}
          onPress={() => void submit()}
        />
      </Card>
    </Section>
  );
}

/** The account's request to link an existing membership: while a person checks it, once refused, or once linked. */
function Activation({ activation, email }: { activation: ActivationRequest; email: string }) {
  const reason = activation.review_reason?.trim();
  if (activation.status === "human_review")
    return (
      <Card padded={false}>
        <Art name="qendra" aspectRatio={2.2} rounded={0} />
        <View style={{ padding: space.lg, gap: space.md }}>
          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: space.sm }}>
            <T variant="caption" ink="muted" style={{ textTransform: "uppercase" }}>
              Aktivizimi i anëtarësisë
            </T>
            <Badge label="Në verifikim" tone="warning" icon="clock" />
          </View>
          <T variant="title">Kërkesa jote për aktivizim po verifikohet.</T>
          <CopyReference reference={activation.reference_number} label="Referenca" />
          <Fact label="Dërguar më" value={formatDateTime(activation.created_at, "short")} />
          <T ink="muted">
            Një person i administratës krahason të dhënat me regjistrin. Vendimin e sheh këtu dhe te
            njoftimet.
          </T>
          <Button
            kind="secondary"
            label="Shiko kërkesën për aktivizim"
            icon="globe"
            accessibilityHint="Hapet në shfletues"
            onPress={() => openWeb("/aktivizo")}
          />
          {email ? (
            <T variant="small" ink="muted">
              Je kyçur si {email}.
            </T>
          ) : null}
        </View>
      </Card>
    );

  if (activation.status === "verified")
    return (
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: space.sm }}>
          <T variant="caption" ink="muted" style={{ textTransform: "uppercase" }}>
            Aktivizimi i anëtarësisë
          </T>
          <Badge label="U verifikua" tone="success" icon="check" />
        </View>
        <T variant="heading">Anëtarësia u lidh me këtë llogari.</T>
        <Fact label="Referenca" value={activation.reference_number} selectable />
        <Fact label="Dërguar më" value={formatDateTime(activation.created_at, "short")} />
      </Card>
    );

  return (
    <Card style={{ gap: space.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: space.sm }}>
        <T variant="caption" ink="muted" style={{ textTransform: "uppercase" }}>
          Aktivizimi i anëtarësisë
        </T>
        <Badge label="Nuk u miratua" tone="neutral" />
      </View>
      <T variant="title">Anëtarësia nuk u lidh me këtë llogari.</T>
      <Fact label="Referenca" value={activation.reference_number} selectable />
      {reason ? <Notice title="Arsyeja e administratës" body={reason} /> : null}
      <T ink="muted">
        Nëse numri i anëtarit ishte i gabuar, provo përsëri me numrin e saktë. Përndryshe mund të aplikosh si
        anëtar i ri.
      </T>
      <Button
        kind="secondary"
        label="Provo me një numër tjetër anëtari"
        icon="globe"
        accessibilityHint="Hapet në shfletues"
        onPress={() => openWeb("/aktivizo")}
      />
      <ApplyAgain />
    </Card>
  );
}

/** The way to apply as a new member, offered only to an account that has no application. */
function ApplyAgain() {
  const { data } = usePortal();
  if (data.account) return null;
  return <Button label="Apliko si anëtar i ri" icon="arrowRight" onPress={() => router.push("/apply")} />;
}
