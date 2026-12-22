// «Kërkesat e mia»: what the member asked the privacy team and where each request
// stands, the requests still with the team before the finished ones, and the
// kinds of request they can make. An application waiting for the member's answer
// is named first, since nothing moves until they answer.

import { router } from "expo-router";
import { View } from "react-native";

import { isOpenPrivacyRequest, isUnfinishedPrivacyRequest } from "@/app/portal/portal-data";

import { ActivationCard, RequestCard, RequestGlyph } from "~/components/requests-card";
import { usePortal } from "~/lib/portal";
import {
  OPEN_REQUEST_LIMIT,
  offeredActions,
  openNewRequest,
  PRIVACY_ANSWER_DAYS,
  requestIcon,
  teamMessages,
} from "~/lib/requests-words";
import { Icon } from "~/ui/Icon";
import { Button, Card, Divider, Empty, Failed, Loading, Notice, Row, Screen, Section, T } from "~/ui/kit";
import { QaBanner } from "~/ui/QaBanner";
import { space, useTheme } from "~/ui/theme";

export default function Requests() {
  const { colors } = useTheme();
  const { data, loading, error, refresh, refreshing, now } = usePortal();
  if (loading) return <Loading />;
  if (error && !data.account && !data.privacyRequests.length)
    return <Failed message={error.message} onRetry={() => void refresh()} />;

  const account = data.account;
  const newestFirst = [...data.privacyRequests].sort((a, b) => b.created_at - a.created_at);
  const unfinished = newestFirst.filter((request) => isUnfinishedPrivacyRequest(request.status));
  const finished = newestFirst.filter((request) => !isUnfinishedPrivacyRequest(request.status));
  const checking = data.activation?.status === "human_review" ? data.activation : null;
  const atLimit =
    data.privacyRequests.filter((request) => isOpenPrivacyRequest(request.status)).length >=
    OPEN_REQUEST_LIMIT;
  const latestOf = (id: string) => teamMessages(data.privacyNotes, id)[0];

  const waiting = account?.status === "additional_information_requested";
  const reason = waiting
    ? data.applicationHistory
        .find((entry) => entry.to_status === "additional_information_requested")
        ?.public_reason?.trim()
    : "";

  return (
    <Screen refreshing={refreshing} onRefresh={() => void refresh()}>
      <QaBanner />
      {error ? <Notice tone="warning" title="Të dhënat nuk u rifreskuan" body={error.message} /> : null}

      {waiting ? (
        <Notice
          tone="accent"
          icon="document"
          title="Administrata pret përgjigjen tënde"
          body={reason ? `«${reason}»` : "Lexo shënimin e administratës te ecuria e aplikimit."}
          action={{ label: "Përgjigju administratës", onPress: () => router.push("/application") }}
        />
      ) : null}

      <View style={{ gap: space.md }}>
        <View style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-start" }}>
          <Icon name="clock" size={18} color={colors.muted} />
          <T variant="small" ink="muted" style={{ flex: 1 }}>
            Një person i ekipit të privatësisë përgjigjet brenda {PRIVACY_ANSWER_DAYS} ditësh.
          </T>
        </View>
        {atLimit ? (
          <Notice
            tone="warning"
            title={`Ke ${OPEN_REQUEST_LIMIT} kërkesa në shqyrtim, sa lejohen njëkohësisht.`}
            body="Një kërkesë e re hapet sapo ekipi t’i përgjigjet njërës prej tyre."
          />
        ) : (
          <Button label="Kërkesë e re" icon="plus" onPress={() => openNewRequest()} />
        )}
      </View>

      {unfinished.length || checking || finished.length ? (
        <>
          {unfinished.length || checking ? (
            <Section title="Në shqyrtim">
              {checking ? <ActivationCard activation={checking} /> : null}
              {unfinished.map((request) => (
                <RequestCard key={request.id} request={request} latest={latestOf(request.id)} now={now} />
              ))}
            </Section>
          ) : null}
          {finished.length ? (
            <Section title="Të përfunduara">
              {finished.map((request) => (
                <RequestCard key={request.id} request={request} latest={latestOf(request.id)} now={now} />
              ))}
            </Section>
          ) : null}
        </>
      ) : (
        <Empty
          art="aplikimi"
          title="Nuk ke dërguar ende asnjë kërkesë."
          body="Kur dërgon një kërkesë, këtu shfaqen referenca, statusi, afati dhe përgjigjja e ekipit."
        />
      )}

      <Section title="Bëj një kërkesë" hint="Çdo kërkesë e shqyrton një person dhe merr një referencë.">
        <Card padded={false}>
          {offeredActions(Boolean(account)).map((action, index) => (
            <View key={action.type} style={{ paddingHorizontal: space.lg }}>
              {index ? <Divider /> : null}
              <View style={{ opacity: atLimit ? 0.55 : 1 }}>
                <Row
                  icon={requestIcon(action.type)}
                  title={action.title}
                  subtitle={action.hint}
                  onPress={atLimit ? undefined : () => openNewRequest(action.type)}
                  accessibilityHint="Hap formularin e kërkesës"
                />
              </View>
            </View>
          ))}
        </Card>
        <RequestKindsNote />
      </Section>
    </Screen>
  );
}

/** The website's reminder that this is a test environment, under the kinds of request. */
function RequestKindsNote() {
  return (
    <View style={{ flexDirection: "row", gap: space.md, alignItems: "center", paddingHorizontal: space.xs }}>
      <RequestGlyph name="shield" tone="neutral" size={32} />
      <T variant="small" ink="muted" style={{ flex: 1 }}>
        Mjedis testimi: kjo nuk është procedurë zyrtare dhe përdor vetëm të dhëna fiktive.
      </T>
    </View>
  );
}
