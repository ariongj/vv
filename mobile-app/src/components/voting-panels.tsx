// The parts of a consultation below the ballot: its results once they are published
// (or why they are not yet), and how the vote is protected, in the words of the
// website's voting page (app/portal/Voting.tsx).

import { View } from "react-native";

import { plural, type PollRecord, type VotingData } from "@/app/portal/portal-data";
import { formatNumber } from "@/lib/format";

import { isSecret, resultsRule, tally } from "~/lib/voting-model";
import { Icon } from "~/ui/Icon";
import { Bar, Card, T } from "~/ui/kit";
import { space, useTheme } from "~/ui/theme";

const ballots = (count: number) => `${formatNumber(count)} ${plural(count, "votë", "vota")}`;

export function PollResults({ voting, poll, open }: { voting: VotingData; poll: PollRecord; open: boolean }) {
  const { colors } = useTheme();
  const rule = resultsRule(poll, open);
  if (!poll.results_available)
    return rule ? (
      <Card>
        <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
          <Icon name="chart" size={20} color={colors.muted} />
          <T variant="heading" accessibilityRole="header">
            Rezultatet
          </T>
        </View>
        <T ink="muted">{rule}</T>
      </Card>
    ) : null;

  const { counts, total, most } = tally(voting, poll);
  const secret = isSecret(poll);
  return (
    <Card style={{ gap: space.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <Icon name="chart" size={20} color={colors.successInk} />
        <T variant="heading" accessibilityRole="header">
          Rezultatet
        </T>
      </View>
      {poll.results_withheld ? (
        <T>
          U hodhën {ballots(poll.ballots_cast ?? 0)}. Numërimi sipas alternativave nuk publikohet, sepse me
          kaq pak vota do të tregonte si votoi secili.
        </T>
      ) : total === 0 ? (
        <T>Votimi u mbyll pa asnjë votë të regjistruar.</T>
      ) : (
        <>
          {counts.map(({ option, count }) => {
            const share = Math.round((count / total) * 100);
            const leading = count > 0 && count === most;
            return (
              <View
                key={option.id}
                style={{ gap: 6 }}
                accessible
                accessibilityLabel={`${option.label}: ${ballots(count)}, ${share}%${leading ? ", më shumë vota" : ""}`}
              >
                <View style={{ flexDirection: "row", gap: space.md, alignItems: "flex-start" }}>
                  <T variant={leading ? "bodyStrong" : "body"} style={{ flex: 1 }}>
                    {option.label}
                  </T>
                  <T variant="smallStrong" ink={leading ? "ink" : "muted"}>
                    {ballots(count)} · {share}%
                  </T>
                </View>
                <Bar
                  value={count / total}
                  tone={leading ? "accent" : "neutral"}
                  label={`${option.label}: ${share}%`}
                />
              </View>
            );
          })}
          <T variant="small" ink="muted">
            Gjithsej {ballots(total)}.{" "}
            {secret
              ? "Shfaqen vetëm numrat e përbashkët, kurrë kush si votoi."
              : "Kjo ishte votë me emër: portali publikon vetëm numrat, por organizatorët e autorizuar e shohin zgjedhjen e secilit."}
          </T>
        </>
      )}
    </Card>
  );
}

function Point({ children }: { children: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-start" }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, marginTop: 8, backgroundColor: colors.muted }} />
      <T variant="small" style={{ flex: 1 }}>
        {children}
      </T>
    </View>
  );
}

/** How the vote is kept: secret or with name, one vote each, when results are shown. */
export function BallotTrust({ poll }: { poll: PollRecord }) {
  const { colors } = useTheme();
  const secret = isSecret(poll);
  return (
    <Card style={{ gap: space.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <Icon name="shield" size={18} color={colors.accentInk} />
        <T variant="caption" ink="accent" style={{ textTransform: "uppercase" }}>
          Si mbrohet vota
        </T>
      </View>
      <T variant="heading" accessibilityRole="header">
        {secret ? "Zgjedhja jote mbetet e fshehtë." : "Kjo është votë me emër."}
      </T>
      <View style={{ gap: space.sm }}>
        <Point>
          {secret
            ? "Sistemi ruan që ke votuar, por jo cilën alternativë zgjodhe. Fletëvotimi ruhet pa emër dhe pa orën e dorëzimit."
            : "Zgjedhja jote ruhet e lidhur me llogarinë tënde dhe mund të shihet nga organizatorët e autorizuar. Nuk publikohet me emër."}
        </Point>
        <Point>
          Çdo anëtar me të drejtë vote jep vetëm një votë. Lista e pjesëmarrësve u mbyll kur u hap votimi.
        </Point>
        <Point>
          {poll.result_visibility === "after_close"
            ? "Rezultatet shfaqen vetëm si numra të përbashkët, pasi të mbyllet votimi."
            : "Rezultatet shfaqen vetëm si numra të përbashkët, pasi t’i lirojë komisioni i auditimit."}
        </Point>
      </View>
      <T variant="small" ink="muted">
        Konsultim në mjedis testimi. Nuk është zgjedhje statutore.
      </T>
    </Card>
  );
}
