// «Profili dhe privatësia»: what the administration keeps about the person, the
// channels they agree to be contacted on, the ways to ask for a copy, a correction
// or a withdrawal, the privacy notice, and leaving the account on this phone.

import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useRef, useState } from "react";
import { Alert, Platform, Pressable, Switch, View } from "react-native";

import { channelPhoneError } from "@/app/api/demo/rules";
import {
  applicationState,
  CHANNEL_LABELS,
  type ChannelPreferences,
  errorText,
  initialsOf,
  isActiveStatus,
  type MemberAccount,
  noChannels,
  PortalError,
} from "@/app/portal/portal-data";
import { formatDate, formatDateTime } from "@/lib/format";
import { organizationUnit } from "@/lib/organization";

import { webUrl } from "~/lib/api";
import { usePortal } from "~/lib/portal";
import { openNewRequest, showRequestsTab } from "~/lib/requests-words";
import { useAccount, useSession } from "~/lib/session";
import { Icon } from "~/ui/Icon";
import { Badge, Button, Card, Divider, Failed, Loading, Notice, Row, Screen, Section, T } from "~/ui/kit";
import { QaBanner } from "~/ui/QaBanner";
import { radius, space, useTheme } from "~/ui/theme";
import { ask } from "~/ui/ask";

const CHANNELS = ["email", "sms", "phone", "push"] as const;

export default function Profile() {
  const session = useAccount();
  const { data, loading, error, refresh, refreshing } = usePortal();
  if (loading) return <Loading />;
  if (error && !data.account && !data.preferences)
    return <Failed message={error.message} onRetry={() => void refresh()} />;

  const account = data.account;
  const member = data.hasActiveMembership || isActiveStatus(account?.status);
  return (
    <Screen refreshing={refreshing} onRefresh={() => void refresh()}>
      {error ? <Notice tone="warning" title="Të dhënat nuk u rifreskuan" body={error.message} /> : null}
      <Identity account={account} displayName={session.displayName} email={session.email} member={member} />
      <ProfileFacts account={account} displayName={session.displayName} email={session.email} />
      <Preferences account={account} />
      <DataRequests hasAccount={Boolean(account)} />
      <Privacy />
      <SignIn email={session.email} />
    </Screen>
  );
}

/** The person at the top: initials, name, email and where the membership stands. */
function Identity({
  account,
  displayName,
  email,
  member,
}: {
  account: MemberAccount | null;
  displayName: string;
  email: string;
  member: boolean;
}) {
  const { colors } = useTheme();
  const name = account ? `${account.first_name} ${account.last_name}`.trim() : displayName;
  const state = account ? applicationState(account.status) : null;
  return (
    <View style={{ gap: space.md }}>
      <QaBanner />
      <View style={{ flexDirection: "row", gap: space.lg, alignItems: "center" }}>
        <View
          accessible={false}
          style={{
            width: 64,
            height: 64,
            borderRadius: 32,
            backgroundColor: colors.softAccent,
            borderColor: colors.accent,
            borderWidth: 1,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <T variant="title" ink="accent">
            {initialsOf(name)}
          </T>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <T variant="title" lines={2}>
            {name || "Llogaria jote"}
          </T>
          <T variant="small" ink="muted" lines={1}>
            {email}
          </T>
          {state ? (
            <Badge label={state.label} tone={state.tone} />
          ) : (
            <Badge label="Pa aplikim për anëtarësim" tone="neutral" />
          )}
        </View>
      </View>
      {member ? (
        <Button
          kind="secondary"
          icon="idcard"
          label="Kartela e anëtarit"
          onPress={() => router.push("/card")}
        />
      ) : null}
    </View>
  );
}

/** A label over its value, one under the other, as the facts of a profile read on a phone. */
function FactLine({
  label,
  value,
  missing,
  selectable,
}: {
  label: string;
  value: string;
  missing?: boolean;
  selectable?: boolean;
}) {
  return (
    <View style={{ paddingVertical: space.md, gap: 2 }}>
      <T variant="caption" ink="muted" style={{ textTransform: "uppercase" }}>
        {label}
      </T>
      <T variant="bodyStrong" ink={missing ? "warning" : "ink"} selectable={selectable}>
        {value}
      </T>
    </View>
  );
}

function FactList({
  facts,
}: {
  facts: { label: string; value: string; missing?: boolean; selectable?: boolean }[];
}) {
  return (
    <Card padded={false}>
      {facts.map((fact, index) => (
        <View key={fact.label} style={{ paddingHorizontal: space.lg }}>
          {index ? <Divider /> : null}
          <FactLine {...fact} />
        </View>
      ))}
    </Card>
  );
}

/** What the administration keeps about the person, and how to change it. */
function ProfileFacts({
  account,
  displayName,
  email,
}: {
  account: MemberAccount | null;
  displayName: string;
  email: string;
}) {
  if (!account)
    return (
      <Section
        title="Të dhënat e tua"
        hint="Të dhënat e profilit plotësohen kur dorëzon aplikimin për anëtarësim."
      >
        <FactList
          facts={[
            { label: "Emri në llogari", value: displayName || "—" },
            { label: "Email-i i llogarisë", value: email },
          ]}
        />
        <Button label="Fillo aplikimin" icon="arrowRight" onPress={() => router.push("/apply")} />
      </Section>
    );
  const center = account.assigned_center_id ? organizationUnit(account.assigned_center_id)?.name : null;
  const point = account.assigned_point_id ? organizationUnit(account.assigned_point_id)?.name : null;
  const phone = account.phone?.trim();
  return (
    <Section
      title="Të dhënat e tua"
      hint="Këto të dhëna i ruan administrata nga aplikimi yt. Për të ndryshuar diçka, dërgo një kërkesë korrigjimi: ndryshimin e bën një person pasi ta verifikojë."
    >
      <FactList
        facts={[
          { label: "Emri dhe mbiemri", value: `${account.first_name} ${account.last_name}`.trim() || "—" },
          { label: "Email-i i llogarisë", value: email },
          { label: "Datëlindja", value: account.birth_date ? formatDate(account.birth_date) : "—" },
          { label: "Telefoni", value: phone || "Nuk ka numër në profil", missing: !phone },
          { label: "Komuna", value: account.municipality || "—" },
          {
            label: "Qendra dhe Pika",
            value: `${center ?? "Caktohet pas shqyrtimit"}${point ? `, ${point}` : ""}`,
          },
          { label: "Gjuha e komunikimit", value: account.preferred_language || "Shqip" },
          { label: "Referenca", value: account.reference_number, selectable: true },
        ]}
      />
      <Button
        kind="secondary"
        icon="pencil"
        label="Kërko korrigjim të të dhënave"
        onPress={() => openNewRequest("correction")}
      />
    </Section>
  );
}

type Result = { tone: "success" | "accent"; message: string; phone?: boolean };

/** The channels the person agrees to be contacted on; each switch is saved as soon as it moves. */
function Preferences({ account }: { account: MemberAccount | null }) {
  const { colors } = useTheme();
  const { data, act } = usePortal();
  const stored = data.preferences;
  const saved = stored?.channels ?? noChannels;
  // The channels being sent, and those the server accepted while the account was not read again yet.
  const [pending, setPending] = useState<ChannelPreferences | null>(null);
  const [accepted, setAccepted] = useState<{ channels: ChannelPreferences; over: typeof stored } | null>(
    null,
  );
  const [result, setResult] = useState<Result | null>(null);
  const sending = useRef(false);
  const current = accepted && accepted.over === stored ? accepted.channels : saved;
  const shown = pending ?? current;

  async function change(key: (typeof CHANNELS)[number], on: boolean) {
    if (sending.current) return;
    const next = { ...current, [key]: on };
    // The same rule the server applies: switching SMS or calls on needs a phone number that can be reached.
    const newlyOn = (["sms", "phone"] as const).filter((channel) => next[channel] && !current[channel]);
    if (newlyOn.length && channelPhoneError(newlyOn, account?.phone ?? "")) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
      setResult({
        tone: "accent",
        phone: true,
        // Without an application there is no profile to correct: the number is given in the application.
        message: account
          ? "Për SMS ose telefonata nevojitet një numër telefoni i vlefshëm në profil. Kërko korrigjimin e numrit dhe pastaj aktivizo këtë kanal."
          : "Për SMS ose telefonata nevojitet një numër telefoni. Numrin e jep te aplikimi për anëtarësim; pas aplikimit mund ta aktivizosh këtë kanal.",
      });
      return;
    }
    sending.current = true;
    setPending(next);
    setResult(null);
    try {
      // An answer with existing: true means these channels were stored already: a success too.
      await act({ action: "update_preferences", channels: next });
      setAccepted({ channels: next, over: stored });
      setResult({ tone: "success", message: "Preferencat u ruajtën." });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
    } catch (caught) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
      setResult({
        tone: "accent",
        phone: caught instanceof PortalError && caught.code === "phone_required",
        message: errorText(caught, "Preferencat nuk u ruajtën; kanali mbeti si ishte. Provo përsëri."),
      });
    } finally {
      sending.current = false;
      setPending(null);
    }
  }

  return (
    <Section
      title="Si të kontaktojmë"
      hint="Zgjidh kanalet ku pranon njoftime dhe ftesa. Mund ta ndryshosh këtë zgjedhje kurdo."
    >
      <Card padded={false}>
        {CHANNELS.map((key, index) => {
          const on = shown[key];
          const busy = pending !== null;
          return (
            <View key={key} style={{ paddingHorizontal: space.lg }}>
              {index ? <Divider /> : null}
              <Pressable
                onPress={() => void change(key, !on)}
                disabled={busy}
                accessibilityRole="switch"
                accessibilityLabel={CHANNEL_LABELS[key].name}
                accessibilityHint={CHANNEL_LABELS[key].hint}
                accessibilityState={{ checked: on, disabled: busy }}
                style={({ pressed }) => ({
                  flexDirection: "row",
                  alignItems: "center",
                  gap: space.md,
                  paddingVertical: space.md,
                  minHeight: 64,
                  opacity: pressed ? 0.7 : 1,
                })}
              >
                <View style={{ flex: 1, gap: 2 }}>
                  <T variant="bodyStrong">{CHANNEL_LABELS[key].name}</T>
                  <T variant="small" ink="muted">
                    {CHANNEL_LABELS[key].hint}
                  </T>
                </View>
                <Switch
                  value={on}
                  disabled={busy}
                  onValueChange={(value) => void change(key, value)}
                  trackColor={{ false: colors.field, true: colors.accent }}
                  thumbColor={Platform.OS === "android" ? colors.inverseInk : undefined}
                  ios_backgroundColor={colors.field}
                  accessible={false}
                  importantForAccessibility="no"
                />
              </Pressable>
            </View>
          );
        })}
      </Card>
      {result ? (
        <Notice
          tone={result.tone}
          title={result.tone === "success" ? result.message : "Preferencat nuk u ruajtën"}
          body={result.tone === "success" ? undefined : result.message}
          action={
            result.phone
              ? account
                ? {
                    label: "Kërko korrigjimin e numrit",
                    onPress: () => openNewRequest("correction", "phone"),
                  }
                : { label: "Fillo aplikimin", onPress: () => router.push("/apply") }
              : undefined
          }
        />
      ) : null}
      <T variant="small" ink="muted" accessibilityRole="text">
        {pending
          ? "Duke ruajtur…"
          : stored?.updatedAt
            ? `Ruajtur më ${formatDateTime(stored.updatedAt, "short")}.`
            : "Nuk ke ruajtur ende preferenca."}
      </T>
    </Section>
  );
}

/** The requests about the person's own data, which are made and followed in «Kërkesat e mia». */
function DataRequests({ hasAccount }: { hasAccount: boolean }) {
  return (
    <Section
      title="Kërkesat për të dhënat"
      hint="Kërkesat për të dhënat e tua (kopje, korrigjim, pyetje, tërheqje) i ndjek te «Kërkesat e mia»."
    >
      <Card padded={false}>
        <View style={{ paddingHorizontal: space.lg }}>
          <Row
            icon="download"
            title="Kërko një kopje të të dhënave"
            subtitle="Ekipi përgatit kopjen dhe të njofton kur është gati."
            onPress={() => openNewRequest("export")}
          />
          {hasAccount ? (
            <>
              <Divider />
              <Row
                icon="pencil"
                title="Kërko korrigjim të të dhënave"
                subtitle="Për një të dhënë të pasaktë ose që mungon."
                onPress={() => openNewRequest("correction")}
              />
              <Divider />
              <Row
                icon="logout"
                title="Tërhiqu nga anëtarësimi"
                subtitle="Kërkesë që e shqyrton një person; asgjë nuk fshihet menjëherë."
                onPress={() => openNewRequest("withdrawal")}
              />
            </>
          ) : null}
          <Divider />
          <Row
            icon="inbox"
            title="Kërkesat e mia"
            subtitle="Statusi, afati dhe përgjigjja e ekipit për çdo kërkesë."
            onPress={showRequestsTab}
          />
        </View>
      </Card>
    </Section>
  );
}

/** The privacy notice of the website, and what is kept after a withdrawal. */
function Privacy() {
  const { colors } = useTheme();
  const [opening, setOpening] = useState(false);
  async function openNotice() {
    if (opening) return;
    setOpening(true);
    try {
      await WebBrowser.openBrowserAsync(webUrl("/legal#privacy"), {
        controlsColor: colors.accentInk,
        toolbarColor: colors.surface,
        dismissButtonStyle: "close",
        enableDefaultShareMenuItem: false,
      });
    } catch {
      Alert.alert("Faqja nuk u hap", "Njoftimi i privatësisë nuk u hap. Provo përsëri pas pak.");
    } finally {
      setOpening(false);
    }
  }
  return (
    <Section title="Privatësia">
      <Card padded={false}>
        <View style={{ paddingHorizontal: space.lg }}>
          <Row
            icon="lock"
            title="Njoftimi i privatësisë"
            subtitle="Si ruhen dhe përdoren të dhënat e tua. Hapet faqja e platformës."
            onPress={() => void openNotice()}
            right={<Icon name="globe" size={18} color={colors.muted} />}
            accessibilityHint="Hap faqen në shfletuesin e aplikacionit"
          />
        </View>
      </Card>
      <Card style={{ backgroundColor: colors.raised }}>
        <T variant="caption" ink="muted" style={{ textTransform: "uppercase" }}>
          Ruajtja e të dhënave
        </T>
        <T variant="heading" accessibilityRole="header">
          Jo çdo të dhënë fshihet menjëherë.
        </T>
        <T variant="small">
          Disa të dhëna ruhen aq kohë sa e kërkon ligji, edhe pas një kërkese për tërheqje. Në përgjigje,
          ekipi të shpjegon çfarë ruhet dhe pse.
        </T>
        <T variant="small" ink="muted">
          Mjedis testimi: përdor vetëm të dhëna fiktive.
        </T>
      </Card>
    </Section>
  );
}

/** Who is signed in on this phone, and leaving. */
function SignIn({ email }: { email: string }) {
  const { colors } = useTheme();
  const { signOut } = useSession();
  const [leaving, setLeaving] = useState(false);
  function confirm() {
    ask(
      "Dil nga llogaria?",
      "Seanca mbyllet në këtë pajisje; llogaria dhe aplikimi mbeten të ruajtura.",
      { cancel: "Anulo", confirm: "Dil", destructive: true },
      () => {
        setLeaving(true);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
        void signOut().catch(() => setLeaving(false));
      },
    );
  }
  return (
    <Section title="Llogaria jote">
      <Card padded={false}>
        <View style={{ paddingHorizontal: space.lg }}>
          <FactLine label="Je kyçur si" value={email} selectable />
          <Divider />
          <FactLine label="Verifikimi me dy hapa" value="Nuk ofrohet ende në këtë mjedis testimi" />
        </View>
      </Card>
      <View
        style={{
          flexDirection: "row",
          gap: space.sm,
          alignItems: "flex-start",
          padding: space.md,
          borderRadius: radius.lg,
          backgroundColor: colors.raised,
        }}
      >
        <Icon name="info" size={18} color={colors.muted} />
        <T variant="small" ink="muted" style={{ flex: 1 }}>
          Kur mbaron punën në një pajisje që e përdorin edhe të tjerë, dil nga llogaria.
        </T>
      </View>
      <Button kind="danger" icon="logout" label="Dil nga llogaria" busy={leaving} onPress={confirm} />
    </Section>
  );
}
