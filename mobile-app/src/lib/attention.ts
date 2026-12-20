// What waits for the member, as the website's badges count it: notices not read,
// consultations still open that they have not answered, and an application on which
// the team asked them for more. Counts are given only once the account was read.

import type { PollRecord } from "@/app/portal/portal-data";

import { usePortal } from "./portal";

/** A consultation is open until its closing time, even before the server closes it. */
export const isOpenPoll = (poll: PollRecord, now: number) => poll.status === "open" && poll.closes_at > now;

export function useAttention() {
  const { data, voting, loading, error, now } = usePortal();
  if (loading || error) return { unread: 0, ballots: 0, requests: 0 };
  const unread = data.notifications.filter((item) => !item.read_at).length;
  const ballots = (voting?.polls ?? []).filter((poll) => isOpenPoll(poll, now) && !poll.has_voted).length;
  const requests = data.account?.status === "additional_information_requested" ? 1 : 0;
  return { unread, ballots, requests };
}
