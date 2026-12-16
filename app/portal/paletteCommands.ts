// What the command palette finds in the member's own data: the meetings ahead,
// the votes waiting for them and the requests still with the team. Built from
// what the portal has already read; nothing here reads anything.

import type { PaletteCommand } from "../components/CommandPalette";
import { PLACE_LATER } from "@/lib/event-calendar";
import { dayHeading, formatTime } from "@/lib/format";
import { organizerOf } from "./EventRow";
import {
  isUnfinishedPrivacyRequest,
  MemberEvent,
  PollRecord,
  PrivacyRequest,
  privacyState,
  privacyTypeLabel,
  Rsvp,
  rsvpState,
  UNDER_WAY_MS,
} from "./portal-data";
import { closingText } from "./Voting";

/** With nothing typed, the palette lists this many of the meetings ahead; a search finds every one of them. */
export const PALETTE_EVENTS = 3;

export type PaletteItems = {
  events: MemberEvent[];
  rsvps: Rsvp[];
  /** The polls of the voting read; empty for an account that may not vote. */
  polls: PollRecord[];
  requests: PrivacyRequest[];
  now: number;
};

export type PaletteOpeners = {
  openEvent: (eventId: string) => void;
  openPoll: (pollId: string) => void;
  openRequest: (reference: string) => void;
};

/**
 * The member's items as palette commands, in three groups: "Takimet" (meetings
 * not yet over, the nearest first), "Votimet" (open polls without the member's
 * vote, the one that closes first first) and "Kërkesat" (requests the team has
 * not finished, the newest first). Each opens its item where it lives.
 */
export function portalCommands(
  { events, rsvps, polls, requests, now }: PaletteItems,
  { openEvent, openPoll, openRequest }: PaletteOpeners,
): PaletteCommand[] {
  const statusOf = (eventId: string) => rsvps.find((item) => item.event_id === eventId)?.status;
  const meetings = events
    .filter((event) => event.event_date + UNDER_WAY_MS > now)
    .sort((a, b) => a.event_date - b.event_date)
    .map((event, position): PaletteCommand => {
      const place = event.location?.trim() || PLACE_LATER;
      const state = rsvpState(statusOf(event.id));
      return {
        id: `event-${event.id}`,
        group: "Takimet",
        label: event.title,
        hint: `${dayHeading(event.event_date, now)}, ora ${formatTime(event.event_date)} · ${place}`,
        // A meeting the member holds a place at, or waits for, is among "Regjistrimet e mia".
        keywords: [place, organizerOf(event), state ? `${state.label} regjistrimet e mia` : ""].join(" "),
        icon: "calendar",
        searchOnly: position >= PALETTE_EVENTS,
        run: () => openEvent(event.id),
      };
    });
  const votes = polls
    .filter((poll) => poll.status === "open" && !poll.has_voted && poll.closes_at > now)
    .sort((a, b) => a.closes_at - b.closes_at)
    .map((poll): PaletteCommand => ({
      id: `poll-${poll.id}`,
      group: "Votimet",
      label: `Voto: ${poll.title}`,
      hint: closingText(poll.closes_at, now),
      keywords: "votim votë konsultim",
      icon: "ballot",
      run: () => openPoll(poll.id),
    }));
  const unfinished = requests
    .filter((request) => isUnfinishedPrivacyRequest(request.status))
    .sort((a, b) => b.created_at - a.created_at)
    .map((request): PaletteCommand => ({
      id: `request-${request.id}`,
      group: "Kërkesat",
      label: privacyTypeLabel(request.request_type),
      hint: request.reference_number,
      keywords: `${privacyState(request.status).label} kërkesë kërkesat e mia`,
      icon: "clipboard",
      run: () => openRequest(request.reference_number),
    }));
  return [...meetings, ...votes, ...unfinished];
}
