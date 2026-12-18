// "Ide dhe propozime": the member's ideas with where each stands, its category,
// who may read it, and the team's reply when there is one. A notice of the team's
// reply opens this screen with focus=<id>: that idea is brought into view and marked.

import { router, Stack, useLocalSearchParams } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { Pressable, type ScrollViewInstance, View } from "react-native";

import { type Suggestion, suggestionState } from "@/app/portal/portal-data";
import { formatDate } from "@/lib/format";

import { Disclosure, IconBubble, isMember, MemberGate } from "~/components/more-ui";
import { usePortal } from "~/lib/portal";
import { Art } from "~/ui/Art";
import { Icon } from "~/ui/Icon";
import { Badge, Button, Card, Empty, Failed, Loading, Notice, Screen, T } from "~/ui/kit";
import { QaBanner } from "~/ui/QaBanner";
import { radius, space, useTheme } from "~/ui/theme";

/** What the data API stores when an idea arrives without a description. */
const NO_DESCRIPTION = "[DEMO CONTENT REDACTED]";

export default function Ideas() {
  const { data, loading, error, refresh, refreshing } = usePortal();
  const params = useLocalSearchParams<{ focus?: string | string[] }>();
  const focus = typeof params.focus === "string" ? params.focus : "";
  const { colors } = useTheme();
  const scroll = useRef<ScrollViewInstance>(null);
  const listY = useRef(0);
  const itemY = useRef(new Map<string, number>());
  const waiting = useRef("");
  // The idea pointed to stays marked while the screen is open, after it has been brought into view.
  const [arrived, setArrived] = useState("");
  const [pointed, setPointed] = useState("");
  if (focus !== arrived) {
    setArrived(focus);
    if (focus) setPointed(focus);
  }

  const bringIntoView = useCallback((id: string) => {
    const y = itemY.current.get(id);
    if (y === undefined) return false;
    scroll.current?.scrollTo({ y: Math.max(0, listY.current + y - space.lg), animated: true });
    return true;
  }, []);

  // The idea may not be laid out yet (the list is still loading): it is brought into view once it is.
  useEffect(() => {
    if (!focus) return;
    waiting.current = focus;
    const timer = setTimeout(() => {
      if (bringIntoView(focus)) waiting.current = "";
    }, 0);
    return () => clearTimeout(timer);
  }, [focus, bringIntoView]);

  const member = isMember(data);
  if (loading) return <Loading />;
  if (error && !data.account && !data.hasActiveMembership)
    return <Failed message={error.message} onRetry={() => void refresh()} />;
  if (!member)
    return (
      <MemberGate
        title="Idetë dhe propozimet"
        art="ideja"
        purpose="Këtu anëtarët i dërgojnë ekipit propozime dhe ndjekin përgjigjen për secilin."
      />
    );

  const items = data.suggestions;
  const write = () => router.push("/idea/new");

  return (
    <>
      <Stack.Screen
        options={{
          headerRight: () => (
            <Pressable
              onPress={write}
              accessibilityRole="button"
              accessibilityLabel="Ide e re"
              hitSlop={10}
              style={({ pressed }) => ({ paddingHorizontal: space.xs, opacity: pressed ? 0.6 : 1 })}
            >
              <Icon name="plus" size={24} color={colors.accentInk} />
            </Pressable>
          ),
        }}
      />
      <Screen ref={scroll} refreshing={refreshing} onRefresh={() => void refresh()}>
        <View style={{ gap: space.sm }}>
          <QaBanner />
          <T ink="muted">Paraqit një propozim dhe ndiq përgjigjen e ekipit.</T>
        </View>

        {error ? <Notice tone="warning" title="Të dhënat nuk u rifreskuan" body={error.message} /> : null}

        {items.length ? (
          <>
            <Card padded={false}>
              <Art name="ideja" aspectRatio={2.4} rounded={0} />
              <View style={{ padding: space.lg, gap: space.md }}>
                <T variant="title">Idetë e tua</T>
                <T variant="small" ink="muted">
                  Statusi i çdo ideje ndryshon këtu kur ekipi i Qendrës e lexon dhe i përgjigjet.
                </T>
                <Button label="Ide e re" icon="plus" onPress={write} />
              </View>
            </Card>
            <View
              style={{ gap: space.md }}
              onLayout={(event) => {
                listY.current = event.nativeEvent.layout.y;
              }}
            >
              {items.map((item) => (
                <View
                  key={item.id}
                  onLayout={(event) => {
                    itemY.current.set(item.id, event.nativeEvent.layout.y);
                    if (waiting.current !== item.id) return;
                    // After the list itself has been placed, so the offset holds.
                    setTimeout(() => {
                      if (waiting.current === item.id && bringIntoView(item.id)) waiting.current = "";
                    }, 0);
                  }}
                >
                  <IdeaCard item={item} marked={item.id === pointed} />
                </View>
              ))}
            </View>
          </>
        ) : (
          <Empty
            art="ideja"
            title="Nuk ke dërguar ende asnjë ide."
            body="Ekipi i Qendrës i lexon idetë e anëtarëve dhe përgjigjen e gjen këtu."
            action={{ label: "Shkruaj një ide", onPress: write }}
          />
        )}

        <Notice
          icon="lock"
          title="Identiteti yt nuk publikohet kurrë bashkë me idenë."
          body="Ekipi i Qendrës sheh kush e dërgoi, që të mund të të përgjigjet."
        />
      </Screen>
    </>
  );
}

function IdeaCard({ item, marked }: { item: Suggestion; marked: boolean }) {
  const { colors } = useTheme();
  const state = suggestionState(item.status);
  const text = item.description && item.description !== NO_DESCRIPTION ? item.description : "";
  const reply = item.response_text?.trim() ?? "";
  const when =
    item.created_at && item.updated_at > item.created_at
      ? `Përditësuar më ${formatDate(item.updated_at)}`
      : `Dërguar më ${formatDate(item.created_at ?? item.updated_at)}`;
  const replyTitle = `${item.status === "closed" ? "Arsyeja e mbylljes nga ekipi" : "Përgjigjja e ekipit"}${
    item.responded_at ? `, më ${formatDate(item.responded_at)}` : ""
  }`;
  return (
    <Card style={marked ? { borderColor: colors.accent, borderWidth: 2 } : undefined}>
      <View style={{ flexDirection: "row", gap: space.md, alignItems: "flex-start" }}>
        <IconBubble name="lightbulb" />
        <View style={{ flex: 1, gap: space.xs }}>
          <T variant="heading" accessibilityRole="header">
            {item.title}
          </T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.xs }}>
            <Badge label={state.label} tone={state.tone} />
            <Badge label={item.category} />
          </View>
        </View>
      </View>
      <T variant="small" ink="muted">
        {item.private_submission ? "Vetëm për ekipin" : "Mund të publikohet pa emër"} · {when}
      </T>
      {text ? (
        <Disclosure label="Përshkrimi që dërgove">
          <T variant="small" selectable>
            {text}
          </T>
        </Disclosure>
      ) : null}
      {reply ? (
        // The reply is what the member came back for, so it is always open.
        <View
          style={{
            gap: space.xs,
            padding: space.md,
            borderRadius: radius.lg,
            backgroundColor: colors.raised,
            borderColor: colors.line,
            borderWidth: 1,
          }}
        >
          <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
            <Icon name="chat" size={16} color={colors.accentInk} />
            <T variant="smallStrong" style={{ flex: 1 }}>
              {replyTitle}
            </T>
          </View>
          <T variant="body" selectable>
            {reply}
          </T>
        </View>
      ) : null}
    </Card>
  );
}
