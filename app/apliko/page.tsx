import type { Metadata } from "next";
import { ApplicationWizard } from "./ApplicationWizard";
import { ApplicationStatus, kindForApplicationStatus } from "./ApplicationStatus";
import { accountRoad } from "./account-state";
import { chatGPTSignOutPath, isAdminUser, requireChatGPTUser } from "../chatgpt-auth";
import { AccountStatusPage } from "./AccountStatusPage";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Apliko — Platforma e Anëtarësimit",
  description: "Proces i qartë dhe i mbrojtur për aplikimin e anëtarësimit në mjedisin QA.",
  robots: { index: false, follow: false },
};

export default async function ApplyPage() {
  const user = await requireChatGPTUser("/apliko");

  // An administrative account belongs in the console. It is told so here, as on
  // the sign-in page, instead of being handed a membership form.
  if (isAdminUser(user))
    return (
      <AccountStatusPage home={{ href: "/admin", label: "Administrata" }}>
        <ApplicationStatus
          kind="staff"
          signOutHref={chatGPTSignOutPath("/login?mode=login&return_to=%2Fapliko")}
        />
      </AccountStatusPage>
    );

  const road = await accountRoad(user.userId);

  // One road into membership per account: whoever already applied, is already
  // a member or waits for an activation decision sees where they stand
  // instead of a form the server would refuse.
  if (road.application || road.linkedMember || road.pendingActivation)
    return (
      <AccountStatusPage home={{ href: "/portal", label: "Portali" }}>
        {road.application ? (
          <ApplicationStatus
            kind={kindForApplicationStatus(road.application.status)}
            reference={road.application.reference}
            reason={road.application.reason}
            decidedAt={road.application.decidedAt}
          />
        ) : road.linkedMember ? (
          <ApplicationStatus kind="linked" reference={road.linkedMember} referenceLabel="Numri i anëtarit" />
        ) : (
          <ApplicationStatus
            kind="activation_pending"
            reference={road.pendingActivation ?? undefined}
            referenceLabel="Referenca e kërkesës"
          />
        )}
      </AccountStatusPage>
    );

  return (
    <ApplicationWizard
      session={{ userId: user.userId, displayName: user.displayName, email: user.email }}
      signOutHref={chatGPTSignOutPath("/login?mode=login&return_to=%2Fapliko")}
    />
  );
}
