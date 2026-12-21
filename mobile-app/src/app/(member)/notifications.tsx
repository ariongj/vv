// The member's notices, newest first, as the website's inbox lists them: all of them
// or only the unread ones, each with where it leads. Opening a notice is reading it;
// all can be marked read at once. Ported from app/portal/Notifications.tsx.

import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useState } from "react";
import { AccessibilityInfo, View } from "react-native";

import { emptyPortalData, plural, PortalError } from "@/app/portal/portal-data";

import { NoticeCard } from "~/components/notices-item";
import { followUpFor } from "~/lib/notices-model";
import { usePortal } from "~/lib/portal";
import { Button, Empty, Failed, Loading, Notice, Screen, Segmented } from "~/ui/kit";
import { QaBanner } from "~/ui/QaBanner";
import { space } from "~/ui/theme";

type Filter = "all" | "unread";

export default function NotificationsScreen() {
  const { data, loading, error, refreshing, refresh, act, now } = usePortal();
  const [filter, setFilter] = useState<Filter>("all");
  const [pending, setPending] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  // Shown as read at once, before the server answers; put back if it refuses.
  const [readHere, setReadHere] = useState<string[]>([]);
  // Read during this visit: they stay in the unread view until it is left, so the
  // card does not vanish under the finger.
  const [keep, setKeep] = useState<string[]>([]);
  const retry = () => void refresh();

  if (loading) return <Loading label="Duke ngarkuar njoftimet…" />;
  if (error && data === emptyPortalData) return <Failed message={error.message} onRetry={retry} />;

  const items = data.notifications.map((item) =>
    !item.read_at && readHere.includes(item.id) ? { ...item, read_at: now } : item,
  );
  const unread = items.filter((item) => !item.read_at).length;
  const visible =
    filter === "unread" ? items.filter((item) => !item.read_at || keep.includes(item.id)) : items;

  function show(next: Filter) {
    setFilter(next);
    setKeep([]);
    setAnnouncement("");
  }

  /** Marks one notice, or all of them without an id. A quiet mark says nothing when it works. */
  async function mark(id?: string, quiet = false) {
    if (!quiet && pending) return;
    const flipped = items.filter((item) => !item.read_at && (!id || item.id === id)).map((item) => item.id);
    if (quiet && !flipped.length) return;
    if (!quiet) setPending(id ?? "all");
    setProblem(null);
    setAnnouncement("");
    setKeep((current) => [...current, ...flipped]);
    setReadHere((current) => [...current, ...flipped]);
    try {
      const answer = await act({ action: "mark_notifications_read", ...(id ? { notificationId: id } : {}) });
      if (quiet) return;
      const updated = Number(answer.updated ?? flipped.length);
      const message = id
        ? "Njoftimi u shënua si i lexuar."
        : updated
          ? `${updated} ${plural(updated, "njoftim u shënua si i lexuar", "njoftime u shënuan si të lexuara")}.`
          : "Të gjitha njoftimet ishin tashmë të lexuara.";
      AccessibilityInfo.announceForAccessibility(message);
      if (!id) {
        setAnnouncement(message);
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      }
    } catch (caught) {
      setReadHere((current) => current.filter((item) => !flipped.includes(item)));
      setKeep((current) => current.filter((item) => !flipped.includes(item)));
      setProblem(
        caught instanceof PortalError
          ? caught.message
          : "Njoftimet nuk u shënuan si të lexuara. Provo përsëri.",
      );
    } finally {
      if (!quiet) setPending("");
    }
  }

  return (
    <Screen refreshing={refreshing} onRefresh={retry}>
      <QaBanner />
      {error ? <Notice tone="warning" title="Njoftimet nuk u rifreskuan" body={error.message} /> : null}

      {items.length ? (
        <View style={{ gap: space.md }}>
          <Segmented<Filter>
            label="Filtro njoftimet"
            value={filter}
            onChange={show}
            options={[
              { value: "all", label: "Të gjitha" },
              { value: "unread", label: unread ? `Të palexuara · ${unread}` : "Të palexuara" },
            ]}
          />
          {unread ? (
            <Button
              kind="secondary"
              icon="check"
              label={pending === "all" ? "Duke shënuar…" : "Shëno të gjitha si të lexuara"}
              busy={pending === "all"}
              disabled={Boolean(pending) && pending !== "all"}
              onPress={() => void mark()}
            />
          ) : null}
        </View>
      ) : null}

      {problem ? (
        <Notice
          tone="accent"
          title="Njoftimet nuk u shënuan si të lexuara"
          body={problem}
          action={{ label: "Mbyll", onPress: () => setProblem(null) }}
        />
      ) : null}
      {announcement ? <Notice tone="success" title={announcement} /> : null}

      {visible.length ? (
        <View style={{ gap: space.md }}>
          {visible.map((item) => {
            const followUp = followUpFor(item, data);
            return (
              <NoticeCard
                key={item.id}
                item={item}
                now={now}
                followUp={followUp}
                busy={Boolean(pending)}
                onMarkRead={() => void mark(item.id)}
                onOpen={() => {
                  // Opening a notice is reading it; the mark goes on its way while the item opens.
                  if (!item.read_at) void mark(item.id, Boolean(followUp));
                  followUp?.go();
                }}
              />
            );
          })}
        </View>
      ) : items.length ? (
        <Empty
          art="njoftimet"
          title="I ke lexuar të gjitha njoftimet."
          action={{ label: "Shfaq të gjitha", onPress: () => show("all") }}
        />
      ) : (
        <Empty
          art="njoftimet"
          title="Nuk ke ende asnjë njoftim."
          body="Njoftimet e ekipit dhe përgjigjet për kërkesat e tua shfaqen këtu."
          action={{ label: "Shiko ngjarjet e ardhshme", onPress: () => router.navigate("/events") }}
        />
      )}
    </Screen>
  );
}
