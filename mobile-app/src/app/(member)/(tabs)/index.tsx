// The summary: where the application stands, what waits for the member, the next
// meeting, and the ways into the rest of the app.

import { router } from "expo-router";
import { Platform, View } from "react-native";

import {
  applicationState,
  isActiveStatus,
  isPendingStatus,
  plural,
  UNDER_WAY_MS,
} from "@/app/portal/portal-data";
import { formatDate, formatTime, relativeDay } from "@/lib/format";

import { EventCard, placeOf } from "~/components/EventCard";
import { Highlight, HomeBar, Overview } from "~/components/home-ios";
import { isOpenPoll } from "~/lib/attention";
import { usePortal } from "~/lib/portal";
import { useAccount } from "~/lib/session";
import { closingText, greeting } from "~/lib/words";
import { Art } from "~/ui/Art";
import { Icon, type IconName } from "~/ui/Icon";
import { Badge, Button, Card, Divider, Failed, Loading, Notice, Row, Screen, Section, T } from "~/ui/kit";
import { QaBanner } from "~/ui/QaBanner";
import { radius, space, useTheme } from "~/ui/theme";

const ios = Platform.OS === "ios";

type Task = {
  key: string;
  icon: IconName;
  title: string;
  meta: string;
  tone?: "accent" | "warning";
  run: () => void;
};

export default function Home() {
  const { data } = usePortal();
  return (
    <>
      {ios ? (
        <HomeBar unread={data.notifications.filter((item) => !item.read_at).length}>
          <QaBanner />
        </HomeBar>
      ) : null}
      <Summary />
    </>
  );
}

function Summary() {
  const account = useAccount();
  const { data, voting, votingError, loading, error, refresh, refreshing, now } = usePortal();
  if (loading) return <Loading />;
  if (error && !data.account && !data.events.length)
    return <Failed message={error.message} onRetry={() => void refresh()} />;

  const member = data.hasActiveMembership || isActiveStatus(data.account?.status);
  const firstName = data.account?.first_name || account.displayName.split(" ")[0] || "";
  const today = formatDate(now, "weekday");
  const statusOf = (eventId: string) => data.rsvps.find((item) => item.event_id === eventId)?.status;

  const unread = data.notifications.filter((item) => !item.read_at);
  const openPolls = member
    ? (voting?.polls ?? [])
        .filter((poll) => isOpenPoll(poll, now) && !poll.has_voted)
        .sort((a, b) => a.closes_at - b.closes_at)
    : [];
  const upcoming = data.events
    .filter((event) => event.event_date + UNDER_WAY_MS > now)
    .sort((a, b) => a.event_date - b.event_date);
  const mine = upcoming.filter((event) => statusOf(event.id) === "going");
  const next = mine[0] ?? upcoming[0];
  const featured = ios && member ? next : undefined;
  const soon = mine.filter(
    (event) => event !== featured && ["sot", "nesër"].includes(relativeDay(event.event_date, now)),
  );
  const waitlisted = upcoming.filter((event) => statusOf(event.id) === "waitlist");

  const tasks: Task[] = [
    ...(data.account?.status === "additional_information_requested" && (!ios || member)
      ? [
          {
            key: "answer",
            icon: "chat" as const,
            title: "Ekipi të ka kërkuar të dhëna shtesë",
            meta: "Përgjigju që aplikimi të vazhdojë shqyrtimin.",
            tone: "accent" as const,
            run: () => router.push("/application"),
          },
        ]
      : []),
    ...soon.map((event) => ({
      key: `soon-${event.id}`,
      icon: "calendar" as const,
      title: `${relativeDay(event.event_date, now) === "sot" ? "Sot" : "Nesër"}: ${event.title}`,
      meta: `Ora ${formatTime(event.event_date)} · ${placeOf(event)}`,
      tone: "warning" as const,
      run: () => router.push({ pathname: "/event/[id]", params: { id: event.id } }),
    })),
    ...openPolls.slice(0, 3).map((poll) => ({
      key: `poll-${poll.id}`,
      icon: "ballot" as const,
      title: `Voto: ${poll.title}`,
      meta: `${closingText(poll.closes_at, now)}.`,
      tone: "accent" as const,
      run: () => router.push({ pathname: "/poll/[id]", params: { id: poll.id } }),
    })),
    ...(unread.length
      ? [
          {
            key: "unread",
            icon: "bell" as const,
            title: `${unread.length} ${plural(unread.length, "njoftim i palexuar", "njoftime të palexuara")}`,
            meta: `Më i fundit: ${unread[0].title}`,
            run: () => router.push("/notifications"),
          },
        ]
      : []),
    ...waitlisted
      .filter((event) => event !== featured)
      .map((event) => ({
        key: `wait-${event.id}`,
        icon: "clock" as const,
        title: `Në listën e pritjes: ${event.title}`,
        meta: "Nëse lirohet një vend, regjistrimi konfirmohet vetë dhe merr njoftim.",
        run: () => router.push({ pathname: "/event/[id]", params: { id: event.id } }),
      })),
  ];

  return (
    <Screen refreshing={refreshing} onRefresh={() => void refresh()}>
      <View style={{ gap: space.sm }}>
        {!ios ? <QaBanner /> : null}
        <T variant="display">
          {firstName ? `${greeting(now)}, ${firstName}` : greeting(now)}
          {ios ? "!" : ""}
        </T>
        <T variant={ios ? "small" : "body"} ink="muted">
          {ios ? today.charAt(0).toUpperCase() + today.slice(1) : today}
        </T>
      </View>

      {error ? <Notice tone="warning" title="Të dhënat nuk u rifreskuan" body={error.message} /> : null}

      {member && ios ? (
        <>
          <Highlight event={featured} rsvp={featured && statusOf(featured.id)} now={now} />
          <Overview
            tiles={[
              {
                icon: "ballot",
                count: votingError || !voting ? null : openPolls.length,
                label: "Për votim",
                go: () => router.push("/voting"),
              },
              {
                icon: "calendar",
                count: mine.length,
                label: "Në plan",
                go: () => router.push({ pathname: "/events", params: { view: "calendar" } }),
              },
              {
                icon: "bell",
                count: unread.length,
                label: "Pa lexuar",
                go: () => router.push("/notifications"),
              },
            ]}
          />
        </>
      ) : member ? (
        <Glance />
      ) : (
        <ApplicationCard />
      )}

      {!ios || tasks.length || (member && votingError) ? (
        <Section title={ios ? "Për ty" : "Kërkon vëmendjen tënde"}>
          {votingError && member && (ios || !voting) ? (
            <Notice
              tone="warning"
              title="Votimet nuk u kontrolluan"
              body="Nuk dimë ende nëse ke votime të hapura."
              action={{ label: "Provo përsëri", onPress: () => void refresh() }}
            />
          ) : null}
          {tasks.length ? (
            <Card padded={false}>
              {tasks.map((task, index) => (
                <View key={task.key} style={{ paddingHorizontal: space.lg }}>
                  {index ? <Divider /> : null}
                  <Row
                    icon={task.icon}
                    title={task.title}
                    subtitle={task.meta}
                    tone={task.tone}
                    onPress={task.run}
                  />
                </View>
              ))}
            </Card>
          ) : ios ? null : (
            <Notice
              tone="success"
              title="Asgjë nuk pret veprim nga ti"
              body={
                member
                  ? "Nuk ke votime të hapura dhe i ke lexuar të gjitha njoftimet."
                  : "Vendimi për aplikimin dhe çdo mesazh i ri shfaqen këtu."
              }
            />
          )}
        </Section>
      ) : null}

      {!featured ? (
        <Section
          title={mine.length ? "Takimi yt i radhës" : "Takimi i ardhshëm"}
          action={{
            label: "Kalendari",
            onPress: () => router.push({ pathname: "/events", params: { view: "calendar" } }),
          }}
        >
          {next ? (
            <EventCard event={next} rsvp={statusOf(next.id)} now={now} />
          ) : (
            <Card style={{ alignItems: "flex-start" }}>
              <T variant="bodyStrong">Nuk ka takime të planifikuara</T>
              <T variant="small" ink="muted">
                Kur Qendra jote publikon një takim, e gjen këtu dhe në kalendar.
              </T>
            </Card>
          )}
        </Section>
      ) : null}

      <Section title="Më shumë në portal">
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.md }}>
          <Shortcut icon="lightbulb" label="Ide" onPress={() => router.push("/ideas")} />
          <Shortcut icon="heart" label="Vullnetarizmi" onPress={() => router.push("/volunteer")} />
          <Shortcut icon="wallet" label="Kontributet" onPress={() => router.push("/contributions")} />
          {member ? (
            <Shortcut icon="idcard" label="Kartela" onPress={() => router.push("/card")} />
          ) : (
            <Shortcut icon="user" label="Profili" onPress={() => router.push("/profile")} />
          )}
        </View>
      </Section>

      {data.content.length ? (
        <Section title="Materiale nga ekipi">
          <Card padded={false}>
            {data.content.slice(0, 4).map((item, index) => (
              <View key={item.id} style={{ paddingHorizontal: space.lg, paddingVertical: space.md, gap: 4 }}>
                {index ? <Divider /> : null}
                <T variant="bodyStrong">{item.title}</T>
                <T variant="small" ink="muted" lines={4}>
                  {item.body}
                </T>
              </View>
            ))}
          </Card>
        </Section>
      ) : null}
    </Screen>
  );
}

function Shortcut({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Card
      onPress={onPress}
      accessibilityLabel={label}
      style={{ flexBasis: "46%", flexGrow: 1, alignItems: "flex-start", gap: space.md, padding: space.lg }}
    >
      <View
        style={{
          width: 40,
          height: 40,
          borderRadius: radius.lg,
          backgroundColor: colors.softAccent,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Icon name={icon} size={20} color={colors.accentInk} />
      </View>
      <T variant="bodyStrong">{label}</T>
    </Card>
  );
}

/** For a member: three tiles with what is open now. */
function Glance() {
  const { colors } = useTheme();
  const { data, voting, now } = usePortal();
  const ballots = (voting?.polls ?? []).filter((poll) => isOpenPoll(poll, now) && !poll.has_voted).length;
  const going = data.rsvps.filter(
    (item) =>
      item.status === "going" &&
      data.events.some((event) => event.id === item.event_id && event.event_date + UNDER_WAY_MS > now),
  ).length;
  const unread = data.notifications.filter((item) => !item.read_at).length;
  const tiles: { icon: IconName; value: string; label: string; go: () => void }[] = [
    {
      icon: "ballot",
      value: ballots ? String(ballots) : "—",
      label: ballots ? plural(ballots, "votim të pret", "votime të presin") : "Asnjë votim i hapur",
      go: () => router.push("/voting"),
    },
    {
      icon: "calendar",
      value: going ? String(going) : "—",
      label: going ? plural(going, "takim në plan", "takime në plan") : "Pa takime në plan",
      go: () => router.push("/events"),
    },
    {
      icon: "bell",
      value: unread ? String(unread) : "—",
      label: unread ? plural(unread, "njoftim i ri", "njoftime të reja") : "Asnjë njoftim i ri",
      go: () => router.push("/notifications"),
    },
  ];
  return (
    <View style={{ flexDirection: "row", gap: space.sm }}>
      {tiles.map((tile) => (
        <Card
          key={tile.icon}
          onPress={tile.go}
          accessibilityLabel={tile.value === "—" ? tile.label : `${tile.value} ${tile.label}`}
          style={{
            flex: 1,
            padding: space.md,
            gap: 6,
            backgroundColor: colors.inverse,
            borderColor: colors.inverse,
          }}
        >
          <Icon name={tile.icon} size={20} color={colors.accentOnInverse} />
          <T variant="title" ink="inverse">
            {tile.value}
          </T>
          <T variant="caption" style={{ color: colors.inverseMuted }} lines={3}>
            {tile.label}
          </T>
        </Card>
      ))}
    </View>
  );
}

/** For an account without active membership: the application, and what comes next. */
function ApplicationCard() {
  const { data } = usePortal();
  const account = data.account;
  if (!account)
    return (
      <Card padded={false}>
        <Art name="aplikimi" aspectRatio={2} rounded={0} />
        <View style={{ padding: space.lg, gap: space.md }}>
          <T variant="title">Bëhu anëtar</T>
          <T ink="muted">
            Aplikimi zgjat disa minuta. Qendra jote e shqyrton dhe të njofton këtu për vendimin.
          </T>
          <Button label="Apliko për anëtarësi" icon="arrowRight" onPress={() => router.push("/apply")} />
        </View>
      </Card>
    );
  const state = applicationState(account.status);
  const pending = isPendingStatus(account.status);
  const latest = data.applicationHistory[0];
  return (
    <Card padded={false}>
      <Art name="aplikimi" aspectRatio={2.4} rounded={0} />
      <View style={{ padding: space.lg, gap: space.md }}>
        <Badge label={state.label} tone={state.tone} />
        <T variant="title">
          {account.status === "additional_information_requested"
            ? "Aplikimi pret përgjigjen tënde"
            : pending
              ? "Aplikimi yt është në shqyrtim"
              : account.status === "declined"
                ? "Aplikimi nuk u pranua"
                : "Aplikimi yt"}
        </T>
        <T variant="small" ink="muted">
          Referenca {account.reference_number}
          {account.submitted_at ? ` · dorëzuar më ${formatDate(account.submitted_at)}` : ""}
        </T>
        {latest?.public_reason ? <Notice title="Shënimi i ekipit" body={latest.public_reason} /> : null}
        <Button
          kind={account.status === "additional_information_requested" ? "primary" : "secondary"}
          label={
            account.status === "additional_information_requested" ? "Përgjigju ekipit" : "Shiko aplikimin"
          }
          icon="arrowRight"
          onPress={() => router.push("/application")}
        />
      </View>
    </Card>
  );
}
