// One request to the privacy team: its kind, state, reference and dates, what the
// member wrote, and what the team wrote back, newest first, in the website's words.

import { Stack, useLocalSearchParams } from "expo-router";
import { View } from "react-native";

import { isUnfinishedPrivacyRequest, privacyState, privacyTypeLabel } from "@/app/portal/portal-data";
import { formatDate } from "@/lib/format";

import { RequestGlyph, requestDates } from "~/components/requests-card";
import { usePortal } from "~/lib/portal";
import {
  PRIVACY_ANSWER_DAYS,
  requestDeadline,
  requestIcon,
  showRequestsTab,
  teamMessages,
} from "~/lib/requests-words";
import { Badge, Card, Divider, Empty, Fact, Failed, Loading, Notice, Screen, Section, T } from "~/ui/kit";
import { QaBanner } from "~/ui/QaBanner";
import { space } from "~/ui/theme";

export default function RequestScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { data, loading, error, refresh, refreshing, now } = usePortal();
  if (loading) return <Loading />;
  const request = data.privacyRequests.find((item) => item.id === id);
  if (!request) {
    if (error) return <Failed message={error.message} onRetry={() => void refresh()} />;
    return (
      <Screen refreshing={refreshing} onRefresh={() => void refresh()}>
        <Stack.Screen options={{ title: "Kërkesa" }} />
        <Empty
          icon="inbox"
          title="Kërkesa nuk u gjet"
          body="Mund të jetë lidhje e vjetër ose kërkesë e një llogarie tjetër. Kërkesat e tua i gjen te «Kërkesat e mia»."
          action={{ label: "Kërkesat e mia", onPress: showRequestsTab }}
        />
      </Screen>
    );
  }

  const type = privacyTypeLabel(request.request_type);
  const state = privacyState(request.status);
  const deadline = requestDeadline(request, now);
  const messages = teamMessages(data.privacyNotes, request.id);
  const [latest, ...earlier] = messages;
  const details = request.details?.trim();

  return (
    <Screen refreshing={refreshing} onRefresh={() => void refresh()}>
      <Stack.Screen options={{ title: type }} />
      <QaBanner />
      {error ? <Notice tone="warning" title="Të dhënat nuk u rifreskuan" body={error.message} /> : null}

      <Card style={{ gap: space.md }}>
        <View style={{ flexDirection: "row", gap: space.md, alignItems: "center" }}>
          <RequestGlyph
            name={requestIcon(request.request_type)}
            tone={isUnfinishedPrivacyRequest(request.status) ? "accent" : "neutral"}
            size={48}
          />
          <View style={{ flex: 1, gap: space.sm }}>
            <T variant="title">{type}</T>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
              <Badge label={state.label} tone={state.tone} />
              {deadline === "overdue" ? <Badge label="Afati kaloi" tone="warning" icon="clock" /> : null}
            </View>
          </View>
        </View>
        <Divider />
        <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: space.xl, rowGap: space.md }}>
          <Fact label="Referenca" value={request.reference_number} selectable />
          {requestDates(request, now).map((date) => (
            <Fact key={date.label} label={date.label} value={date.value} />
          ))}
        </View>
      </Card>

      {deadline === "overdue" ? (
        <Notice
          tone="warning"
          title="Afati ka kaluar"
          body={`${latest ? "" : "Ekipi ende nuk është përgjigjur. "}Afati ka kaluar; kërkesa mbetet e hapur te ekipi i privatësisë.`}
        />
      ) : null}

      <Section title="Përgjigjja e ekipit">
        {latest ? (
          <Card>
            <T variant="caption" ink="muted" style={{ textTransform: "uppercase" }}>
              Më {formatDate(latest.created_at)}
            </T>
            <T selectable>{latest.body.trim()}</T>
          </Card>
        ) : (
          <Card>
            <T variant="bodyStrong">Ekipi ende nuk është përgjigjur.</T>
            <T variant="small" ink="muted">
              {request.status === "completed"
                ? "Kërkesa është mbyllur pa mesazh të shkruar nga ekipi."
                : `Një person i ekipit të privatësisë përgjigjet brenda ${PRIVACY_ANSWER_DAYS} ditësh. Kur përgjigjet, merr një njoftim dhe përgjigjen e gjen këtu.`}
            </T>
          </Card>
        )}
      </Section>

      {earlier.length ? (
        <Section title="Historia e kërkesës">
          <Card padded={false}>
            {earlier.map((note, index) => (
              <View
                key={`${note.created_at}-${note.kind}-${note.body.length}`}
                style={{ paddingHorizontal: space.lg }}
              >
                {index ? <Divider /> : null}
                <View style={{ paddingVertical: space.md, gap: 4 }}>
                  <T variant="caption" ink="muted" style={{ textTransform: "uppercase" }}>
                    {formatDate(note.created_at)}
                  </T>
                  <T variant="small" selectable>
                    {note.body.trim()}
                  </T>
                </View>
              </View>
            ))}
          </Card>
        </Section>
      ) : null}

      <Section title="Përshkrimi yt">
        <Card>
          {details ? (
            <T selectable>{details}</T>
          ) : (
            <T variant="small" ink="muted">
              Kërkesa u dërgua pa përshkrim.
            </T>
          )}
        </Card>
      </Section>
    </Screen>
  );
}
