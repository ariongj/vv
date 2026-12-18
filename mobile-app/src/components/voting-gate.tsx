// What an account without active membership sees in place of the consultations:
// what the space is for, why it is closed for this account right now and the way
// out, in the words of the website's Gate (app/portal/ui.tsx) and lockReason
// (app/portal/PortalClient.tsx).

import { router } from "expo-router";
import { View } from "react-native";

import { isPendingStatus, type PortalData } from "@/app/portal/portal-data";

import { Art } from "~/ui/Art";
import { Icon } from "~/ui/Icon";
import { Button, Card, T } from "~/ui/kit";
import { radius, space, useTheme } from "~/ui/theme";

/** Why the member-only spaces are closed for this account, as the portal says it. */
export function lockReason(data: PortalData) {
  const account = data.account;
  const activationPending = !account && data.activation?.status === "human_review";
  if (activationPending)
    return `Kërkesa jote për aktivizim ${data.activation?.reference_number ?? ""} po verifikohet nga një person i administratës. Sapo të miratohet, kjo hapësirë hapet vetë dhe merr njoftim në portal.`;
  if (!account)
    return "Kjo llogari nuk ka ende një aplikim për anëtarësim. Plotëso aplikimin; pasi ta aprovojë një person i administratës, kjo hapësirë hapet vetë.";
  if (isPendingStatus(account.status))
    return `Aplikimi yt ${account.reference_number} është në shqyrtim nga një person i administratës. Sapo të aprovohet, kjo hapësirë hapet vetë dhe merr njoftim në portal.`;
  if (account.status === "suspended")
    return "Anëtarësia jote është e pezulluar, prandaj kjo hapësirë është e mbyllur. Arsyen e gjen te përmbledhja.";
  if (account.status === "declined")
    return "Aplikimi yt nuk u aprovua, prandaj kjo hapësirë mbetet e mbyllur. Arsyen e gjen te përmbledhja.";
  return "Anëtarësia jote nuk është aktive, prandaj kjo hapësirë është e mbyllur.";
}

export function VotingGate({ data }: { data: PortalData }) {
  const { colors } = useTheme();
  const activationPending = !data.account && data.activation?.status === "human_review";
  return (
    <Card padded={false}>
      <Art name="votimi" aspectRatio={2.2} rounded={0} style={{ opacity: 0.55 }} />
      <View style={{ padding: space.lg, gap: space.md }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <View
            style={{
              width: 32,
              height: 32,
              borderRadius: radius.md,
              backgroundColor: colors.raised,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Icon name="lock" size={18} color={colors.muted} />
          </View>
          <T variant="caption" ink="muted" style={{ textTransform: "uppercase" }}>
            Hapet me anëtarësi aktive
          </T>
        </View>
        <T variant="title">Votimet dhe konsultimet</T>
        <T ink="muted">
          Këtu anëtarët votojnë në konsultimet e Qendrës së tyre dhe shohin rezultatet kur publikohen.
        </T>
        <T variant="bodyStrong">{lockReason(data)}</T>
        {activationPending ? null : !data.account ? (
          <Button label="Fillo aplikimin" icon="arrowRight" onPress={() => router.push("/apply")} />
        ) : (
          <Button
            kind="secondary"
            label="Shiko statusin e aplikimit"
            icon="arrowRight"
            onPress={() => router.push("/application")}
          />
        )}
        <T variant="small" ink="muted">
          Pjesëmarrja nuk varet nga asnjë kontribut financiar.
        </T>
      </View>
    </Card>
  );
}
