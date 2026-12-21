// One consultation: its state, the ballot while it is open and the member has not
// voted, the participation code once they have, and the results once they are
// published. The vote is confirmed before it is sent, because it cannot be changed.
// Ported from the website's voting page (app/portal/Voting.tsx).

import * as Haptics from "expo-haptics";
import { router, useLocalSearchParams } from "expo-router";
import { useRef, useState } from "react";
import { AccessibilityInfo, type ScrollViewInstance, View } from "react-native";

import { emptyPortalData, PortalError } from "@/app/portal/portal-data";

import { VotingGate } from "~/components/voting-gate";
import { BallotTrust, PollResults } from "~/components/voting-panels";
import { ReceiptCode } from "~/components/voting-receipt";
import { usePortal } from "~/lib/portal";
import {
  ballotRule,
  FINAL_VOTE,
  groupPolls,
  isOpen,
  isSecret,
  soonLabel,
  stateBadges,
} from "~/lib/voting-model";
import { closingText } from "~/lib/words";
import { Art } from "~/ui/Art";
import { Icon } from "~/ui/Icon";
import { Badge, Button, Card, Failed, Fact, Loading, Notice, Radio, Screen, T } from "~/ui/kit";
import { QaBanner } from "~/ui/QaBanner";
import { radius, space, useTheme } from "~/ui/theme";
import { ask } from "~/ui/ask";

type Problem = { title: string; body?: string };

export default function PollScreen() {
  const { colors } = useTheme();
  const params = useLocalSearchParams<{ id: string }>();
  const pollId = typeof params.id === "string" ? params.id : "";
  const { data, voting, loading, error, votingError, refreshing, refresh, act, now } = usePortal();
  const [selected, setSelected] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<Problem | null>(null);
  // The vote stored from this screen, shown at once even if reading the list again fails.
  const [stored, setStored] = useState<{ pollId: string; receipt: string | null } | null>(null);
  // A choice the server refused because a vote already existed or the poll closed meanwhile.
  const [rejected, setRejected] = useState<{ pollId: string; label: string } | null>(null);
  const casting = useRef(false);
  const scroll = useRef<ScrollViewInstance>(null);
  const outcomeY = useRef(0);
  const retry = () => void refresh();

  if (loading) return <Loading label="Duke ngarkuar votimin…" />;
  if (error && data === emptyPortalData) return <Failed message={error.message} onRetry={retry} />;
  if (!data.hasActiveMembership)
    return (
      <Screen refreshing={refreshing} onRefresh={retry}>
        <VotingGate data={data} />
      </Screen>
    );
  if (!voting)
    return votingError ? (
      <Screen refreshing={refreshing} onRefresh={retry}>
        <Notice
          tone="accent"
          title="Votimet nuk u ngarkuan."
          body={votingError.message}
          action={{ label: "Provo përsëri", onPress: retry }}
        />
      </Screen>
    ) : (
      <Loading label="Duke ngarkuar votimin…" />
    );

  const poll = voting.polls.find((item) => item.id === pollId);
  if (!poll)
    return (
      <Screen refreshing={refreshing} onRefresh={retry}>
        <Notice
          tone="warning"
          title="Ky votim nuk është në listën tënde."
          body="Lista e votuesve ngrihet në çastin kur hapet votimi. Nëse u bëre anëtar ose ndryshove Qendrën pas hapjes, ky votim nuk të përfshin."
        />
        <Button
          kind="secondary"
          label="Shiko votimet e tua"
          icon="ballot"
          onPress={() => router.navigate("/voting")}
        />
      </Screen>
    );

  const open = isOpen(poll, now);
  const secret = isSecret(poll);
  const justVoted = stored?.pollId === poll.id;
  const voted = Boolean(poll.has_voted) || justVoted;
  const receipt = poll.receipt ?? (justVoted ? stored.receipt : null);
  const refusedHere = rejected?.pollId === poll.id && !justVoted ? rejected : null;
  const options = voting.pollOptions.filter((item) => item.poll_id === poll.id);
  const selectedOption = options.find((item) => item.id === selected);
  const badges = stateBadges(poll, open, voted);
  const soon = soonLabel(poll, open, now);
  // The ballot that waits next, once this one is done.
  const next = groupPolls(voting.polls, now).waiting.find((item) => item.id !== poll.id);

  async function cast(optionId: string, label: string) {
    if (!poll || casting.current) return;
    casting.current = true;
    setBusy(true);
    setProblem(null);
    try {
      const answer = await act({ action: "vote", pollId: poll.id, optionId }, { voting: true });
      setStored({ pollId: poll.id, receipt: typeof answer.receipt === "string" ? answer.receipt : null });
      setSelected("");
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      AccessibilityInfo.announceForAccessibility("Vota jote është regjistruar.");
      setTimeout(
        () => scroll.current?.scrollTo({ y: Math.max(0, outcomeY.current - space.lg), animated: true }),
        60,
      );
    } catch (caught) {
      const reason = caught instanceof PortalError ? caught.message : "Provo përsëri.";
      const conflict = caught instanceof PortalError && caught.status === 409;
      // The ballot and the choice stay on screen; the button is the retry.
      setProblem({
        title: conflict ? "Kjo zgjedhje nuk u regjistrua." : "Vota nuk u regjistrua.",
        body: reason,
      });
      if (conflict) setRejected({ pollId: poll.id, label });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
      // The poll may have closed, or the vote may have been given from another device: show what the server holds.
      void refresh();
    } finally {
      casting.current = false;
      setBusy(false);
    }
  }

  function confirm() {
    if (!poll || busy) return;
    if (!selectedOption) {
      setProblem({ title: "Zgjidh një alternativë për të vazhduar." });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
      return;
    }
    setProblem(null);
    const choice = selectedOption;
    ask(
      "Konfirmo votën",
      `${poll.title}\n\nZgjedhja jote: ${choice.label}\n\n${ballotRule(secret)}\n\n${FINAL_VOTE}`,
      { cancel: "Ndrysho zgjedhjen", confirm: "Dorëzo votën" },
      () => void cast(choice.id, choice.label),
    );
  }

  return (
    <Screen ref={scroll} refreshing={refreshing} onRefresh={retry}>
      <QaBanner />
      {votingError ? (
        <Notice
          tone="warning"
          title="Votimet nuk u rifreskuan"
          body={votingError.message}
          action={{ label: "Provo përsëri", onPress: retry }}
        />
      ) : null}

      <Card padded={false}>
        {/* A hand choosing on a phone while the vote is open; the assembly once it is over. */}
        <Art name={open && !voted ? "votimi" : "kuvendi"} aspectRatio={2.2} rounded={0} />
        <View style={{ padding: space.lg, gap: space.md }}>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
            {badges.map((badge) => (
              <Badge key={badge.label} label={badge.label} tone={badge.tone} icon={badge.icon} />
            ))}
            <Badge label={secret ? "Votë e fshehtë" : "Votë me emër"} icon={secret ? "lock" : "user"} />
            {soon ? <Badge label={soon} tone="warning" icon="clock" /> : null}
          </View>
          <T variant="title">{poll.title}</T>
          {poll.description ? <T ink="muted">{poll.description}</T> : null}
          <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
            <Icon name="clock" size={16} color={colors.muted} />
            <T variant="smallStrong" ink={soon ? "warning" : "muted"} style={{ flex: 1 }}>
              {closingText(poll.closes_at, now, !open)}
            </T>
          </View>
        </View>
      </Card>

      <View
        style={{ gap: space.lg }}
        onLayout={(event) => {
          outcomeY.current = event.nativeEvent.layout.y;
        }}
      >
        {voted ? (
          <>
            <Card tone="success" style={{ gap: space.md }}>
              <View style={{ flexDirection: "row", gap: space.md, alignItems: "center" }}>
                <View
                  style={{
                    width: 40,
                    height: 40,
                    borderRadius: radius.round,
                    backgroundColor: colors.successInk,
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <Icon name="check" size={22} color={colors.successSurface} strokeWidth={2.5} />
                </View>
                <T variant="heading" accessibilityRole="header" style={{ flex: 1 }}>
                  {refusedHere ? "Ke votuar më parë në këtë votim." : "Vota jote është regjistruar."}
                </T>
              </View>
              {refusedHere ? (
                <Notice
                  tone="warning"
                  title={
                    refusedHere.label
                      ? `Zgjedhja «${refusedHere.label}» nuk u regjistrua.`
                      : "Zgjedhja e fundit nuk u regjistrua."
                  }
                  body="Vota jote ishte dhënë tashmë nga një pajisje tjetër dhe vlen ajo."
                />
              ) : null}
              <T variant="small">
                {secret
                  ? "Kodi më poshtë vërteton vetëm që ke marrë pjesë. Ai nuk tregon cilën alternativë zgjodhe dhe nuk lidhet me të."
                  : "Kodi më poshtë vërteton pjesëmarrjen tënde në këtë votim."}{" "}
                Vota nuk mund të ndryshohet ose të jepet përsëri.
              </T>
              {receipt ? (
                <ReceiptCode code={receipt} />
              ) : (
                <Fact label="Kodi i pjesëmarrjes" value="I ruajtur në llogarinë tënde" />
              )}
            </Card>
            {next ? (
              <Card style={{ gap: space.md }}>
                <T variant="bodyStrong">Të pret një votim tjetër: «{next.title}»</T>
                <T variant="small" ink="muted">
                  {closingText(next.closes_at, now)}
                </T>
                <Button
                  label="Vazhdo te votimi tjetër"
                  icon="arrowRight"
                  onPress={() => router.replace({ pathname: "/poll/[id]", params: { id: next.id } })}
                />
              </Card>
            ) : justVoted ? (
              <Card style={{ gap: space.md }}>
                <T variant="bodyStrong">Nuk të pret asnjë votim tjetër.</T>
                <Button kind="secondary" label="Kthehu te përmbledhja" onPress={() => router.navigate("/")} />
              </Card>
            ) : null}
          </>
        ) : !open ? (
          <Notice
            tone={refusedHere ? "warning" : "neutral"}
            icon="lock"
            title="Ky votim është mbyllur pa votën tënde."
            body={
              refusedHere
                ? `${refusedHere.label ? `Zgjedhja «${refusedHere.label}»` : "Vota jote"} nuk u regjistrua, sepse votimi u mbyll para se ajo të mbërrinte.`
                : "Pas mbylljes nuk pranohen më vota."
            }
          />
        ) : (
          <Card style={{ gap: space.md }}>
            <T variant="heading" accessibilityRole="header">
              Zgjidh një alternativë
            </T>
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel="Zgjidh një alternativë"
              style={{ gap: space.sm }}
            >
              {options.map((option) => (
                <Radio
                  key={option.id}
                  label={option.label}
                  selected={selected === option.id}
                  onPress={() => {
                    if (busy) return;
                    if (selected !== option.id) void Haptics.selectionAsync().catch(() => undefined);
                    setSelected(option.id);
                    setProblem(null);
                  }}
                />
              ))}
            </View>
            {problem ? <Notice tone="accent" title={problem.title} body={problem.body} /> : null}
            <View style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-start" }}>
              <Icon name={secret ? "lock" : "eye"} size={16} color={colors.muted} />
              <T variant="small" ink="muted" style={{ flex: 1 }}>
                {ballotRule(secret)} {FINAL_VOTE}
              </T>
            </View>
            <Button
              label={busy ? "Duke regjistruar…" : "Voto"}
              icon="ballot"
              busy={busy}
              accessibilityHint="Kërkon konfirmim para se vota të dërgohet"
              onPress={confirm}
            />
          </Card>
        )}
      </View>

      <PollResults voting={voting} poll={poll} open={open} />
      <BallotTrust poll={poll} />
    </Screen>
  );
}
