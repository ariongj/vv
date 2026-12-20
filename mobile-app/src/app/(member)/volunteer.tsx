// "Vullnetarizmi": the sample opportunities of the concept, the same for every
// member and every Centre. Only the member's interest is stored: no list of
// interests reaches the team yet and no time is set, so the cards promise neither.

import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useRef, useState } from "react";
import { AccessibilityInfo, View } from "react-native";

import { VOLUNTEER_OPPORTUNITY_IDS } from "@/app/api/demo/rules";
import { PortalError } from "@/app/portal/portal-data";

import { IconBubble, isMember, MemberGate } from "~/components/more-ui";
import { usePortal } from "~/lib/portal";
import { Art, type ArtName } from "~/ui/Art";
import { Icon, type IconName } from "~/ui/Icon";
import { Badge, Button, Card, Failed, Loading, Notice, Screen, Segmented, T } from "~/ui/kit";
import { QaBanner } from "~/ui/QaBanner";
import { space, useTheme } from "~/ui/theme";

type OpportunityId = (typeof VOLUNTEER_OPPORTUNITY_IDS)[number];
type Opportunity = {
  title: string;
  summary: string;
  place: string;
  duration: string;
  kind: string;
  icon: IconName;
  art: ArtName;
};

// The website's sample opportunities (app/portal/Volunteer.tsx), one for each id the data API accepts.
const details: Record<OpportunityId, Opportunity> = {
  "volunteer-welcome": {
    title: "Mirëpritje në forum lokal",
    summary: "Mirëprit pjesëmarrësit, ndihmo me regjistrimin dhe orientimin në sallë.",
    place: "Prishtinë",
    duration: "2 orë",
    kind: "Organizim",
    icon: "users",
    art: "stenda",
  },
  "volunteer-access": {
    title: "Mbështetje për qasshmëri",
    summary: "Ndihmo që salla dhe materialet të jenë të qasshme për çdo pjesëmarrës.",
    place: "Prishtinë",
    duration: "3 orë",
    kind: "Logjistikë",
    icon: "heart",
    art: "takimi",
  },
  "volunteer-digital": {
    title: "Përgatitje e materialeve publike",
    summary: "Përgatit dhe kontrollo materialet që ndahen me publikun para një takimi.",
    place: "Online",
    duration: "90 minuta",
    kind: "Digjitale",
    icon: "document",
    art: "punetoria",
  },
};
const opportunities = VOLUNTEER_OPPORTUNITY_IDS.map((id) => ({ id, ...details[id] }));
type Place = "all" | "Prishtinë" | "Online";
const PLACES: readonly { value: Place; label: string }[] = [
  { value: "all", label: "Të gjitha" },
  { value: "Prishtinë", label: "Prishtinë" },
  { value: "Online", label: "Online" },
];

export default function Volunteer() {
  const { data, loading, error, refresh, refreshing, act } = usePortal();
  const [filter, setFilter] = useState<Place>("all");
  const [pending, setPending] = useState<{ id: string; withdraw: boolean } | null>(null);
  const [problems, setProblems] = useState<Record<string, string | null>>({});
  const [withdrawn, setWithdrawn] = useState<string[]>([]);
  // What the server answered for a change made here, until the list is read again by pulling it.
  const [answered, setAnswered] = useState<Record<string, string>>({});
  const saving = useRef(false);

  if (loading) return <Loading />;
  if (error && !data.account && !data.hasActiveMembership)
    return <Failed message={error.message} onRetry={() => void refresh()} />;
  if (!isMember(data))
    return (
      <MemberGate
        title="Vullnetarizmi"
        art="vullnetaret"
        purpose="Këtu anëtarët shprehin interes për mundësitë shembull të vullnetarizmit."
      />
    );

  // A withdrawn interest stays stored with its status, so only the current ones count.
  const stored = new Map(data.volunteerInterests.map((item) => [item.opportunity_id, item.status]));
  const isRegistered = (id: string) => (answered[id] ?? stored.get(id)) === "interested";
  const visible = opportunities.filter((item) => filter === "all" || item.place === filter);

  async function change(id: string, title: string, withdraw: boolean) {
    if (saving.current) return;
    saving.current = true;
    setPending({ id, withdraw });
    setProblems((current) => ({ ...current, [id]: null }));
    setWithdrawn((current) => current.filter((item) => item !== id));
    try {
      const answer = await act<{ status?: unknown }>({
        action: "volunteer_interest",
        opportunityId: id,
        ...(withdraw ? { withdraw: true } : {}),
      });
      const status =
        typeof answer.status === "string" ? answer.status : withdraw ? "withdrawn" : "interested";
      setAnswered((current) => ({ ...current, [id]: status }));
      if (withdraw) setWithdrawn((current) => [...current, id]);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      AccessibilityInfo.announceForAccessibility(
        withdraw ? `Interesi yt për «${title}» u tërhoq.` : `Interesi yt për «${title}» u regjistrua.`,
      );
    } catch (caught) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
      setProblems((current) => ({
        ...current,
        [id]:
          caught instanceof PortalError
            ? caught.message
            : withdraw
              ? "Interesi nuk u tërhoq dhe mbetet i regjistruar. Provo përsëri."
              : "Interesi nuk u regjistrua. Provo përsëri.",
      }));
    } finally {
      saving.current = false;
      setPending(null);
    }
  }

  return (
    <Screen
      refreshing={refreshing}
      onRefresh={() => {
        setAnswered({});
        void refresh();
      }}
    >
      <View style={{ gap: space.sm }}>
        <QaBanner />
        <Art name="vullnetaret" aspectRatio={2.2} />
        <T ink="muted">Shpreh interes për një mundësi shembull; ruhet vetëm interesi yt.</T>
      </View>

      {error ? <Notice tone="warning" title="Të dhënat nuk u rifreskuan" body={error.message} /> : null}

      <Segmented label="Filtro sipas vendit" options={PLACES} value={filter} onChange={setFilter} />

      {visible.map((item) => (
        <OpportunityCard
          key={item.id}
          item={item}
          registered={isRegistered(item.id)}
          withdrawn={withdrawn.includes(item.id)}
          problem={problems[item.id] ?? null}
          busyLabel={
            pending?.id === item.id ? (pending.withdraw ? "Duke tërhequr…" : "Duke regjistruar…") : null
          }
          locked={Boolean(pending) && pending?.id !== item.id}
          onChange={(withdraw) => void change(item.id, item.title, withdraw)}
        />
      ))}

      <Notice
        title="Regjistrohet vetëm interesi yt për një mundësi shembull."
        body="Portali nuk mban pikë, renditje ose vlerësime për anëtarët dhe angazhimi vullnetar nuk ndryshon të drejtat e anëtarësimit."
      />
    </Screen>
  );
}

function OpportunityCard({
  item,
  registered,
  withdrawn,
  problem,
  busyLabel,
  locked,
  onChange,
}: {
  item: Opportunity & { id: string };
  registered: boolean;
  withdrawn: boolean;
  problem: string | null;
  /** Named after the request in flight, also while the card already shows its outcome. */
  busyLabel: string | null;
  locked: boolean;
  onChange: (withdraw: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <Card padded={false}>
      <Art name={item.art} aspectRatio={2.6} rounded={0} />
      <View style={{ padding: space.lg, gap: space.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
          <IconBubble name={item.icon} />
          <View style={{ flex: 1, flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
            <Badge label={item.kind} />
            {registered ? <Badge label="Interesi u regjistrua" tone="success" icon="check" /> : null}
          </View>
        </View>
        <View style={{ gap: space.xs }}>
          <T variant="heading" accessibilityRole="header">
            {item.title}
          </T>
          <T variant="small" ink="muted">
            {item.summary}
          </T>
        </View>
        <View style={{ flexDirection: "row", gap: space.lg, flexWrap: "wrap" }}>
          <Detail icon="pin" label="Vendi" value={item.place} color={colors.muted} />
          <Detail icon="clock" label="Kohëzgjatja" value={item.duration} color={colors.muted} />
        </View>
        {problem ? <Notice tone="accent" title={problem} /> : null}
        {registered ? (
          <>
            <T variant="small">
              Ruhet vetëm interesi yt; ekipi nuk merr ende listë interesash dhe orari nuk caktohet. Lajmet e
              ekipit i gjen te Njoftimet.
            </T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              <Button
                kind="secondary"
                compact
                label={busyLabel ?? "Tërhiq interesin"}
                busy={Boolean(busyLabel)}
                disabled={locked}
                accessibilityHint={`Tërhiq interesin për: ${item.title}`}
                onPress={() => onChange(true)}
              />
              <Button
                kind="ghost"
                compact
                icon="bell"
                label="Njoftimet"
                onPress={() => router.push("/notifications")}
              />
            </View>
          </>
        ) : (
          <>
            {withdrawn ? (
              <Notice
                tone="success"
                title="Interesi yt u tërhoq."
                body="Nëse ndryshon mendje, mund ta shprehësh sërish."
              />
            ) : null}
            <Button
              label={busyLabel ?? "Shpreh interes"}
              icon="heart"
              busy={Boolean(busyLabel)}
              disabled={locked}
              accessibilityHint={`Shpreh interes për: ${item.title}`}
              onPress={() => onChange(false)}
            />
          </>
        )}
      </View>
    </Card>
  );
}

function Detail({
  icon,
  label,
  value,
  color,
}: {
  icon: IconName;
  label: string;
  value: string;
  color: string;
}) {
  return (
    <View
      style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}
      accessible
      accessibilityLabel={`${label}: ${value}`}
    >
      <Icon name={icon} size={16} color={color} />
      <View>
        <T variant="caption" ink="muted">
          {label}
        </T>
        <T variant="smallStrong">{value}</T>
      </View>
    </View>
  );
}
