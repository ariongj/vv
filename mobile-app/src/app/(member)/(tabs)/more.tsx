// "Tjera": the account, the rest of the portal (notices, ideas, volunteering,
// contributions, profile, the member card or the application), the pages that
// stay on the website, and signing out.

import Constants from "expo-constants";
import { router } from "expo-router";
import { View } from "react-native";

import { applicationState, initialsOf } from "@/app/portal/portal-data";

import { CountBadge, isActivationPending, isMember } from "~/components/more-ui";
import { useAttention } from "~/lib/attention";
import { openWebPage } from "~/lib/more-share";
import { usePortal } from "~/lib/portal";
import { useAccount, useSession } from "~/lib/session";
import { Icon, type IconName } from "~/ui/Icon";
import { Badge, Button, Card, Divider, Notice, Row, Screen, Section, T } from "~/ui/kit";
import { QaBanner } from "~/ui/QaBanner";
import { space, type Tone, useTheme } from "~/ui/theme";
import { ask } from "~/ui/ask";

type Line = {
  key: string;
  icon: IconName;
  title: string;
  subtitle: string;
  run: () => void;
  count?: number;
  hint?: string;
};

export default function More() {
  const account = useAccount();
  const { signOut } = useSession();
  const { colors } = useTheme();
  const { data, loading, error, refresh, refreshing } = usePortal();
  const { unread } = useAttention();

  const member = isMember(data);
  const unknown = loading || Boolean(error && !data.account && !data.hasActiveMembership);
  const name =
    account.displayName.trim() ||
    (data.account ? `${data.account.first_name} ${data.account.last_name}`.trim() : "") ||
    "Llogaria jote";
  const role: { label: string; tone: Tone } = loading
    ? { label: "Statusi po verifikohet", tone: "neutral" }
    : unknown
      ? { label: "Statusi nuk u lexua", tone: "neutral" }
      : member
        ? { label: "Anëtar testues · aktiv", tone: "success" }
        : data.account
          ? {
              label: `Aplikim · ${applicationState(data.account.status).label.toLocaleLowerCase("sq")}`,
              tone: applicationState(data.account.status).tone,
            }
          : isActivationPending(data)
            ? { label: "Aktivizim · në verifikim", tone: "warning" }
            : { label: "Pa aplikim", tone: "neutral" };
  const closed = member || unknown ? undefined : "Hapet me anëtarësi aktive.";

  const portal: Line[] = [
    {
      key: "notifications",
      icon: "bell",
      title: "Njoftimet",
      subtitle: "Njoftimet e ekipit dhe përgjigjet për kërkesat e tua.",
      run: () => router.push("/notifications"),
      count: unread,
      hint: unread ? `${unread} të palexuara` : undefined,
    },
    {
      key: "ideas",
      icon: "lightbulb",
      title: "Ide dhe propozime",
      subtitle: closed ?? "Paraqit një propozim dhe ndiq përgjigjen e ekipit.",
      run: () => router.push("/ideas"),
    },
    {
      key: "volunteer",
      icon: "heart",
      title: "Vullnetarizmi",
      subtitle: closed ?? "Shpreh interes për një mundësi shembull.",
      run: () => router.push("/volunteer"),
    },
    {
      key: "contributions",
      icon: "wallet",
      title: "Kontributet",
      subtitle: "Kontribute prove, pa pagesë dhe pa ndryshim të të drejtave.",
      run: () => router.push("/contributions"),
    },
  ];

  const own: Line[] = [
    {
      key: "profile",
      icon: "user",
      title: "Profili dhe privatësia",
      subtitle: "Të dhënat e tua, kanalet e kontaktit dhe hyrja.",
      run: () => router.push("/profile"),
    },
    ...(member
      ? [
          {
            key: "card",
            icon: "idcard" as const,
            title: "Kartela e anëtarit",
            subtitle: "Kartelë testimi, jo dëshmi zyrtare anëtarësimi.",
            run: () => router.push("/card"),
          },
        ]
      : data.account
        ? [
            {
              key: "application",
              icon: "clipboard" as const,
              title: "Aplikimi yt",
              subtitle: `${applicationState(data.account.status).label} · ${data.account.reference_number}`,
              run: () => router.push("/application"),
            },
          ]
        : unknown
          ? []
          : [
              {
                key: "apply",
                icon: "plus" as const,
                title: "Apliko për anëtarësi",
                subtitle: "Aplikimi zgjat disa minuta dhe e shqyrton Qendra jote.",
                run: () => router.push("/apply"),
              },
            ]),
  ];

  const web: Line[] = [
    {
      key: "site",
      icon: "globe",
      title: "Faqja publike",
      subtitle: "Lajmet, ngjarjet publike dhe qendrat.",
      run: () => void openWebPage("/", colors),
      hint: "Hapet në shfletues",
    },
    {
      key: "privacy",
      icon: "lock",
      title: "Njoftimi për privatësinë",
      subtitle: "Si përpunohen të dhënat në këtë mjedis testimi.",
      run: () => void openWebPage("/legal#privacy", colors),
      hint: "Hapet në shfletues",
    },
  ];

  function confirmSignOut() {
    ask(
      "Të dalësh nga llogaria?",
      "Në këtë telefon do të duhet të kyçesh përsëri me emailin dhe fjalëkalimin.",
      { cancel: "Anulo", confirm: "Dil", destructive: true },
      () => void signOut(),
    );
  }

  const version = Constants.expoConfig?.version;

  return (
    <Screen refreshing={refreshing} onRefresh={() => void refresh()}>
      <QaBanner />

      <Card
        onPress={() => router.push("/profile")}
        accessibilityLabel={`${name}. ${account.email}. ${role.label}.`}
        accessibilityHint="Hap profilin dhe privatësinë"
        style={{ flexDirection: "row", alignItems: "center", gap: space.md }}
      >
        <View
          style={{
            width: 56,
            height: 56,
            borderRadius: 28,
            backgroundColor: colors.inverse,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <T variant="heading" ink="inverse">
            {initialsOf(name)}
          </T>
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <T variant="heading" lines={2}>
            {name}
          </T>
          {account.email ? (
            <T variant="small" ink="muted" lines={1}>
              {account.email}
            </T>
          ) : null}
          <Badge label={role.label} tone={role.tone} />
        </View>
        <Icon name="chevron" size={18} color={colors.muted} />
      </Card>

      {error ? <Notice tone="warning" title="Të dhënat nuk u rifreskuan" body={error.message} /> : null}

      <Section title="Në portal">
        <Lines lines={portal} />
      </Section>

      <Section title="Llogaria">
        <Lines lines={own} />
      </Section>

      <Section title="Në shfletues">
        <Lines lines={web} />
        <T variant="small" ink="muted">
          Konsola e ekipit punon vetëm në shfletues. Aplikacioni është vetëm për anëtarët.
        </T>
      </Section>

      <Button kind="danger" icon="logout" label="Dil nga llogaria" onPress={confirmSignOut} />

      <T variant="caption" ink="muted" style={{ textAlign: "center" }}>
        {version ? `Versioni ${version} · ` : ""}Koncept privat me të dhëna fiktive
      </T>
    </Screen>
  );
}

function Lines({ lines }: { lines: Line[] }) {
  const { colors } = useTheme();
  return (
    <Card padded={false}>
      {lines.map((line, index) => (
        <View key={line.key} style={{ paddingHorizontal: space.lg }}>
          {index ? <Divider /> : null}
          <Row
            icon={line.icon}
            title={line.title}
            subtitle={line.subtitle}
            onPress={line.run}
            accessibilityHint={line.hint}
            right={
              line.count ? (
                <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
                  <CountBadge count={line.count} />
                  <Icon name="chevron" size={18} color={colors.muted} />
                </View>
              ) : undefined
            }
          />
        </View>
      ))}
    </Card>
  );
}
