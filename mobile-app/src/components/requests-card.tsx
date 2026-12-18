// A request to the privacy team as a card in the list: its kind, its state, the
// reference, when it was sent and when the answer is due, and the team's latest
// message. Tapping it opens the request. Also the request to link an existing
// membership while a person checks it, which the website lists among the requests.

import { View } from "react-native";

import {
  type ActivationRequest,
  type PrivacyNote,
  type PrivacyRequest,
  privacyState,
  privacyTypeLabel,
} from "@/app/portal/portal-data";
import { formatDate } from "@/lib/format";

import { openRequest, requestDeadline, requestIcon } from "~/lib/requests-words";
import { Icon, type IconName } from "~/ui/Icon";
import { Badge, Card, Fact, T } from "~/ui/kit";
import { radius, space, type Tone, toneColors, useTheme } from "~/ui/theme";

/** The drawing of a kind of request on a soft square, as the website draws it beside each request. */
export function RequestGlyph({
  name,
  tone = "accent",
  size = 40,
}: {
  name: IconName;
  tone?: Tone;
  size?: number;
}) {
  const { colors } = useTheme();
  const c = tone === "neutral" ? { surface: colors.raised, ink: colors.ink } : toneColors(colors, tone);
  return (
    <View
      style={{
        width: size,
        height: size,
        borderRadius: radius.lg,
        backgroundColor: tone === "accent" ? colors.softAccent : c.surface,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <Icon name={name} size={Math.round(size / 2)} color={tone === "accent" ? colors.accentInk : c.ink} />
    </View>
  );
}

/** The dates of a request as the website lists them: sent, then the deadline or the last change. */
export function requestDates(request: PrivacyRequest, now: number): { label: string; value: string }[] {
  const deadline = requestDeadline(request, now);
  const dates = [{ label: "Dërguar më", value: formatDate(request.created_at) }];
  if (deadline === "due" && request.due_at)
    dates.push({ label: "Përgjigjja pritet deri më", value: formatDate(request.due_at) });
  else if (deadline === "overdue" && request.due_at)
    dates.push({ label: "Afati ishte më", value: formatDate(request.due_at) });
  else if (request.updated_at && request.updated_at !== request.created_at)
    dates.push({ label: "Ndryshimi i fundit", value: formatDate(request.updated_at) });
  return dates;
}

export function RequestCard({
  request,
  latest,
  now,
}: {
  request: PrivacyRequest;
  /** The team's latest message about it, if any. */
  latest?: PrivacyNote;
  now: number;
}) {
  const { colors } = useTheme();
  const type = privacyTypeLabel(request.request_type);
  const state = privacyState(request.status);
  const deadline = requestDeadline(request, now);
  const dates = requestDates(request, now);
  const finished = request.status === "completed";
  return (
    <Card
      onPress={() => openRequest(request.id)}
      accessibilityLabel={[
        `${type}, ${state.label}${deadline === "overdue" ? ", afati kaloi" : ""}.`,
        `Referenca ${request.reference_number}.`,
        ...dates.map((date) => `${date.label} ${date.value}.`),
        latest ? "Ka përgjigje nga ekipi." : "",
      ]
        .filter(Boolean)
        .join(" ")}
      accessibilityHint="Hap kërkesën"
    >
      <View style={{ flexDirection: "row", gap: space.md, alignItems: "flex-start" }}>
        <RequestGlyph name={requestIcon(request.request_type)} tone={finished ? "neutral" : "accent"} />
        <View style={{ flex: 1, gap: space.sm }}>
          <T variant="heading">{type}</T>
          <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
            <Badge label={state.label} tone={state.tone} />
            {deadline === "overdue" ? <Badge label="Afati kaloi" tone="warning" icon="clock" /> : null}
          </View>
        </View>
        <Icon name="chevron" size={18} color={colors.muted} />
      </View>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          columnGap: space.xl,
          rowGap: space.md,
          marginTop: space.xs,
        }}
      >
        <Fact label="Referenca" value={request.reference_number} />
        {dates.map((date) => (
          <Fact key={date.label} label={date.label} value={date.value} />
        ))}
      </View>
      {latest ? (
        <View
          style={{
            marginTop: space.xs,
            padding: space.md,
            borderRadius: radius.lg,
            backgroundColor: colors.raised,
            gap: 2,
          }}
        >
          <T variant="caption" ink="muted">
            Përgjigjja e ekipit, më {formatDate(latest.created_at)}
          </T>
          <T variant="small" lines={3}>
            {latest.body.trim()}
          </T>
        </View>
      ) : null}
    </Card>
  );
}

/** The request to link an existing membership while a person checks it; read only, as on the website. */
export function ActivationCard({ activation }: { activation: ActivationRequest }) {
  return (
    <Card>
      <View style={{ flexDirection: "row", gap: space.md, alignItems: "flex-start" }}>
        <RequestGlyph name="idcard" tone="warning" />
        <View style={{ flex: 1, gap: space.sm }}>
          <T variant="heading">Kërkesa për aktivizim të anëtarësisë</T>
          <Badge label="Në verifikim" tone="warning" />
        </View>
      </View>
      <View
        style={{
          flexDirection: "row",
          flexWrap: "wrap",
          columnGap: space.xl,
          rowGap: space.md,
          marginTop: space.xs,
        }}
      >
        <Fact label="Referenca" value={activation.reference_number} selectable />
        <Fact label="Dërguar më" value={formatDate(activation.created_at)} />
      </View>
      <T variant="small" ink="muted">
        Një person i administratës krahason të dhënat me regjistrin. Vendimin e sheh në përmbledhje dhe te
        njoftimet.
      </T>
    </Card>
  );
}
