// How the consultations are ordered, labelled and counted, as the website's voting
// page does it (app/portal/Voting.tsx); the helpers there live inside a .tsx file of
// the website, so the pure ones are copied here. Nothing here renders anything.

import type { PollRecord, Tone, VotingData } from "@/app/portal/portal-data";
import { formatDateTime, relativeDay } from "@/lib/format";

import { isOpenPoll } from "./attention";
import type { IconName } from "~/ui/Icon";

export const isOpen = isOpenPoll;

export type PollGroups = { waiting: PollRecord[]; voted: PollRecord[]; closed: PollRecord[] };

/**
 * The polls in the order a member works through them: those waiting for their vote,
 * those voted while still open, then the closed ones. Among open polls the one that
 * closes first comes first; among closed polls the latest to close comes first.
 */
export function groupPolls(polls: PollRecord[], now: number): PollGroups {
  const soonest = (a: PollRecord, b: PollRecord) => a.closes_at - b.closes_at;
  const open = polls.filter((poll) => isOpen(poll, now));
  return {
    waiting: open.filter((poll) => !poll.has_voted).sort(soonest),
    voted: open.filter((poll) => poll.has_voted).sort(soonest),
    closed: polls.filter((poll) => !isOpen(poll, now)).sort((a, b) => b.closes_at - a.closes_at),
  };
}

/** The drawing in front of a poll: a ballot that waits, a vote given, results to read, or closed. */
export function pollIcon(poll: PollRecord, open: boolean, voted = Boolean(poll.has_voted)): IconName {
  if (poll.results_available) return "chart";
  if (voted) return "check";
  return open ? "ballot" : "lock";
}

/** Where a poll stands for this member. A closed poll they voted in says both. */
export function stateBadges(poll: PollRecord, open: boolean, voted = Boolean(poll.has_voted)) {
  const badges: { label: string; tone: Tone; icon?: IconName }[] = [];
  if (voted) badges.push({ label: "Ke votuar", tone: "success", icon: "check" });
  else if (open) badges.push({ label: "I hapur", tone: "accent" });
  if (!open) badges.push({ label: "I mbyllur", tone: "neutral", icon: "lock" });
  return badges;
}

/** "Mbyllet sot" or "Mbyllet nesër" for an open poll that closes soon; "" otherwise. */
export function soonLabel(poll: PollRecord, open: boolean, now: number) {
  if (!open) return "";
  const day = relativeDay(poll.closes_at, now);
  return day === "sot" ? "Mbyllet sot" : day === "nesër" ? "Mbyllet nesër" : "";
}

export const isSecret = (poll: PollRecord) => poll.ballot_type === "secret";

/** What the ballot type means, in the words of the website's confirmation step. */
export const ballotRule = (secret: boolean) =>
  secret
    ? "Votë e fshehtë: sistemi ruan që ke votuar, por jo cilën alternativë zgjodhe."
    : "Votë me emër: organizatorët e autorizuar e shohin zgjedhjen tënde.";

export const FINAL_VOTE = "Pas dorëzimit vota nuk mund të ndryshohet ose të tërhiqet.";

/** Why results are not shown yet, or null when they are. */
export function resultsRule(poll: PollRecord, open: boolean) {
  if (poll.results_available) return null;
  if (poll.result_visibility === "after_close")
    return open
      ? `Rezultatet publikohen kur votimi mbyllet, më ${formatDateTime(poll.closes_at)}.`
      : "Rezultatet po përgatiten për publikim.";
  return "Rezultatet publikohen pasi t’i lirojë komisioni i auditimit. Deri atëherë askush nuk i sheh në portal.";
}

/** The options of a poll with the ballots each received, as far as the server publishes them. */
export function tally(voting: VotingData, poll: PollRecord) {
  const options = voting.pollOptions.filter((item) => item.poll_id === poll.id);
  const counts = options.map((option) => ({
    option,
    count: Number(
      voting.pollVotes.find((vote) => vote.poll_id === poll.id && vote.option_id === option.id)?.vote_count ??
        0,
    ),
  }));
  const total = counts.reduce((sum, item) => sum + item.count, 0);
  const most = counts.reduce((max, item) => Math.max(max, item.count), 0);
  return { options, counts, total, most };
}
