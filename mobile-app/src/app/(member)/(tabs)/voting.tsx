// The "Voto" tab: the consultations this member may take part in, in the order the
// website lists them (those waiting for the vote, the one closing first on top; then
// those voted while open; then the closed ones with their results). An account
// without active membership sees why the space is closed and the way out.

import { router } from "expo-router";
import { View } from "react-native";

import { emptyPortalData } from "@/app/portal/portal-data";

import { VotingGate } from "~/components/voting-gate";
import { PollCard } from "~/components/voting-poll-card";
import { usePortal } from "~/lib/portal";
import { groupPolls } from "~/lib/voting-model";
import { Empty, Failed, Loading, Notice, Screen, Section, T } from "~/ui/kit";
import { QaBanner } from "~/ui/QaBanner";
import { space } from "~/ui/theme";

export default function VotingTab() {
  const { data, voting, loading, error, votingError, refreshing, refresh, now } = usePortal();
  const retry = () => void refresh();

  if (loading) return <Loading label="Duke ngarkuar votimet e tua…" />;
  // The account was never read: whether it may vote is not known yet.
  if (error && data === emptyPortalData) return <Failed message={error.message} onRetry={retry} />;

  if (!data.hasActiveMembership)
    return (
      <Screen refreshing={refreshing} onRefresh={retry}>
        <QaBanner />
        <VotingGate data={data} />
      </Screen>
    );

  if (!voting)
    return (
      <Screen refreshing={refreshing} onRefresh={retry}>
        {votingError ? (
          <Notice
            tone="accent"
            title="Votimet nuk u ngarkuan."
            body={votingError.message}
            action={{ label: "Provo përsëri", onPress: retry }}
          />
        ) : (
          <Loading label="Duke ngarkuar votimet e tua…" />
        )}
      </Screen>
    );

  const groups = groupPolls(voting.polls, now);
  const empty = !voting.polls.length;

  return (
    <Screen refreshing={refreshing} onRefresh={retry}>
      <QaBanner />
      {votingError ? (
        <Notice
          tone="warning"
          title="Votimet nuk u rifreskuan"
          body={votingError.message}
          action={{ label: "Provo përsëri", onPress: retry }}
        />
      ) : null}

      {empty ? (
        <Empty
          art="votimi"
          title="Nuk ka asnjë votim për ty tani."
          body="Një votim i ri për ty e gjen këtu dhe merr njoftim në portal. Lista e votuesve ngrihet në çastin kur hapet votimi, prandaj një votim i hapur para anëtarësimit tënd nuk të përfshin."
          action={{
            label: "Shiko kalendarin e takimeve",
            onPress: () => router.push({ pathname: "/events", params: { view: "calendar" } }),
          }}
        />
      ) : null}

      {!empty && !groups.waiting.length ? (
        <Notice
          title="Nuk të pret asnjë votim tani."
          body="Më poshtë janë votimet ku ke marrë pjesë dhe rezultatet e tyre."
        />
      ) : null}

      {groups.waiting.length ? (
        <Section title="Presin votën tënde">
          {groups.waiting.map((poll, index) => (
            <PollCard key={poll.id} poll={poll} now={now} featured={index === 0} />
          ))}
        </Section>
      ) : null}

      {groups.voted.length ? (
        <Section title="Ke votuar">
          {groups.voted.map((poll) => (
            <PollCard key={poll.id} poll={poll} now={now} />
          ))}
        </Section>
      ) : null}

      {groups.closed.length ? (
        <Section title="Votimet e mbyllura dhe rezultatet">
          {groups.closed.map((poll) => (
            <PollCard key={poll.id} poll={poll} now={now} />
          ))}
        </Section>
      ) : null}

      {empty ? null : (
        <View style={{ paddingHorizontal: space.xs }}>
          <T variant="small" ink="muted" style={{ textAlign: "center" }}>
            Konsultim në mjedis testimi. Nuk është zgjedhje statutore.
          </T>
        </View>
      )}
    </Screen>
  );
}
