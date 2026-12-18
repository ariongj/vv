// "Kontributet": the year's total against the QA ceiling, a test contribution that
// moves no money, and the history with each record's document. The checks before
// sending are the server's own, in its order and with its sentences.

import * as Haptics from "expo-haptics";
import { useRef, useState } from "react";
import { Pressable, Text, type TextInputInstance, View } from "react-native";

import {
  ANNUAL_CONTRIBUTION_CEILING_EUR,
  annualCeilingMessage,
  CONTRIBUTION_MINIMUM_CENTS,
  MONTHLY_LIMIT_MESSAGE,
  MONTHLY_PLEDGE_MAXIMUM_EUR,
  monthlyRoomCents,
} from "@/app/api/demo/rules";
import {
  type Contribution,
  contributionStateLabel,
  contributionTypeLabel,
  PortalError,
} from "@/app/portal/portal-data";
import { formatCents, formatDateTime, formatMoney, parseAmount } from "@/lib/format";

import { shareContributionReceipt, shareTextFile } from "~/lib/more-share";
import { usePortal } from "~/lib/portal";
import {
  Bar,
  Button,
  Card,
  Divider,
  Empty,
  Failed,
  Field,
  Loading,
  Notice,
  Screen,
  Section,
  Segmented,
  T,
} from "~/ui/kit";
import { QaBanner } from "~/ui/QaBanner";
import { radius, space, type as typeScale, useTheme } from "~/ui/theme";

const QUICK_AMOUNTS = [5, 12, 20];
const MINIMUM_EUR = CONTRIBUTION_MINIMUM_CENTS / 100;
/** Said wherever a monthly amount is chosen, so the yearly total is never a surprise. */
const COUNTS_TWELVE_TIMES = "Një shumë mujore llogaritet dymbëdhjetë herë në kufirin vjetor.";
type Cadence = "one_time" | "monthly";
const CADENCES: readonly { value: Cadence; label: string }[] = [
  { value: "one_time", label: "Një herë" },
  { value: "monthly", label: "Çdo muaj" },
];

/** One row per record; text values are quoted so a comma never splits a cell (as the website's list). */
function recordsCsv(records: Contribution[]) {
  const cell = (value: string) => `"${value.replace(/"/g, '""')}"`;
  return [
    ["Referenca", "Shuma (EUR)", "Lloji", "Statusi", "Data"].map(cell).join(","),
    ...records.map((item) =>
      [
        item.transaction_reference,
        (item.amount_cents / 100).toFixed(2).replace(".", ","),
        contributionTypeLabel(item.payment_type),
        contributionStateLabel(item.status),
        formatDateTime(item.created_at, "numeric"),
      ]
        .map(cell)
        .join(","),
    ),
  ].join("\n");
}

const failure = (caught: unknown, fallback: string) =>
  caught instanceof PortalError ? caught.message : fallback;

export default function Contributions() {
  const { data, loading, error, refresh, refreshing, now, act } = usePortal();
  const [amountText, setAmountText] = useState("12");
  const [cadence, setCadence] = useState<Cadence>("one_time");
  const [amountError, setAmountError] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState<{ id: string; reference: string; amount: number } | null>(null);
  const [sharing, setSharing] = useState<string | null>(null);
  const [shareProblem, setShareProblem] = useState<string | null>(null);
  const saving = useRef(false);
  const amountInput = useRef<TextInputInstance>(null);

  if (loading) return <Loading />;
  if (error && !data.account && !data.hasActiveMembership && !data.contributions.length)
    return <Failed message={error.message} onRetry={() => void refresh()} />;

  const records = data.contributions;
  const annualTotalCents = data.annualContributionTotalCents;
  const annualPledgeCents = data.annualPledgeCents;
  const ceilingCents = ANNUAL_CONTRIBUTION_CEILING_EUR * 100;
  const remainingCents = Math.max(0, ceilingCents - annualTotalCents);
  const year = new Date(now).getUTCFullYear();
  const ceilingReached = remainingCents < CONTRIBUTION_MINIMUM_CENTS;
  // A monthly amount is paid twelve times, so it may take a twelfth of what is
  // left at most, and never more than the monthly maximum the server applies.
  const monthlyCents = monthlyRoomCents(remainingCents);
  const roomCents = cadence === "monthly" ? monthlyCents : remainingCents;
  const typedAmount = parseAmount(amountText);
  const amountHint =
    cadence === "one_time"
      ? `Nga ${formatMoney(MINIMUM_EUR)} deri në ${formatCents(remainingCents)}.`
      : monthlyCents >= CONTRIBUTION_MINIMUM_CENTS
        ? `Nga ${formatMoney(MINIMUM_EUR)} deri në ${formatCents(monthlyCents)} në muaj. ${COUNTS_TWELVE_TIMES}`
        : `${COUNTS_TWELVE_TIMES} Këtë vit mbeten ${formatCents(remainingCents)}, që mund të shtohen vetëm si kontribut i njëhershëm.`;

  function checkAmount(): number | null {
    // In Albanian the comma separates the cents, so "12,345" has no clear
    // reading: twelve thousand, or twelve euros with three decimals.
    if (/^\s*\d{1,3},\d{3}\s*(€|eur(o)?)?\s*$/i.test(amountText)) {
      setAmountError(
        "Kjo shumë mund të lexohet në dy mënyra. Për centët shkruaj dy shifra pas presjes (12,35); për mijëshet përdor pikën (12.345).",
      );
      return null;
    }
    const amount = parseAmount(amountText);
    if (amount === null) {
      setAmountError("Shkruaj shumën me numra, për shembull 12 ose 12,50.");
      return null;
    }
    if (amount < MINIMUM_EUR) {
      setAmountError(`Shuma më e vogël është ${formatMoney(MINIMUM_EUR)}.`);
      return null;
    }
    const cents = Math.round(amount * 100);
    if (cadence === "monthly" && cents > MONTHLY_PLEDGE_MAXIMUM_EUR * 100) {
      setAmountError(MONTHLY_LIMIT_MESSAGE);
      return null;
    }
    if (cents > roomCents) {
      setAmountError(annualCeilingMessage(cadence, remainingCents, annualPledgeCents));
      return null;
    }
    return Math.round(amount * 100) / 100;
  }

  async function submit() {
    if (saving.current) return;
    setProblem(null);
    setAmountError("");
    setSaved(null);
    const amount = checkAmount();
    if (amount === null) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
      amountInput.current?.focus();
      return;
    }
    saving.current = true;
    setBusy(true);
    try {
      const answer = await act<{ id?: unknown; reference?: unknown }>({
        action: "simulate_contribution",
        amount,
        cadence,
      });
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      setSaved({ id: String(answer.id ?? ""), reference: String(answer.reference ?? ""), amount });
    } catch (caught) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
      const message = failure(caught, "Kontributi nuk u regjistrua. Provo përsëri.");
      if (caught instanceof PortalError && caught.field === "amount") {
        setAmountError(message);
        amountInput.current?.focus();
      } else setProblem(message);
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }

  async function shareReceipt(id: string, reference: string) {
    if (sharing) return;
    setSharing(id);
    setShareProblem(null);
    try {
      await shareContributionReceipt(id, reference);
    } catch (caught) {
      setShareProblem(failure(caught, "Dokumenti nuk u përgatit. Provo përsëri."));
    } finally {
      setSharing(null);
    }
  }

  async function shareList() {
    if (sharing) return;
    setSharing("list");
    setShareProblem(null);
    try {
      await shareTextFile(`kontributet-${year}.csv`, recordsCsv(records), "csv", "Lista e kontributeve");
    } catch (caught) {
      setShareProblem(failure(caught, "Lista nuk u përgatit. Provo përsëri."));
    } finally {
      setSharing(null);
    }
  }

  return (
    <Screen keyboard refreshing={refreshing} onRefresh={() => void refresh()}>
      <QaBanner />

      {error ? <Notice tone="warning" title="Të dhënat nuk u rifreskuan" body={error.message} /> : null}

      <Card>
        <T variant="caption" ink="muted" style={{ textTransform: "uppercase" }}>
          Viti {year}
        </T>
        <T variant="display">{formatCents(annualTotalCents)}</T>
        <T variant="small" ink="muted">
          {annualPledgeCents
            ? `të llogaritura në kufirin vjetor, përfshirë ${formatCents(annualPledgeCents)} të premtuara në aplikim`
            : "të llogaritura në kufirin vjetor"}
        </T>
        <View style={{ paddingVertical: space.xs }}>
          <Bar
            value={annualTotalCents / ceilingCents}
            tone={ceilingReached ? "warning" : "accent"}
            label={`${formatCents(annualTotalCents)} nga kufiri vjetor ${formatMoney(ANNUAL_CONTRIBUTION_CEILING_EUR)}`}
          />
        </View>
        <T variant="small">
          {ceilingReached
            ? `Kufiri vjetor prej ${formatMoney(ANNUAL_CONTRIBUTION_CEILING_EUR)} është arritur.`
            : `Mbeten ${formatCents(remainingCents)} nga kufiri vjetor prej ${formatMoney(ANNUAL_CONTRIBUTION_CEILING_EUR)}.`}
          {records.some((item) => item.payment_type === "recurring") ? ` ${COUNTS_TWELVE_TIMES}` : ""}
        </T>
        <T variant="small" ink="muted">
          Kontributi është vullnetar. Nuk është kusht për anëtarësim dhe nuk ndryshon asnjë të drejtë.
        </T>
      </Card>

      <Card style={{ gap: space.md }}>
        <View style={{ gap: 2 }}>
          <T variant="caption" ink="warning" style={{ textTransform: "uppercase" }}>
            Mjedis testimi · asnjë pagesë
          </T>
          <T variant="heading" accessibilityRole="header">
            Regjistro një kontribut prove
          </T>
        </View>
        {ceilingReached ? (
          <Notice
            tone="warning"
            title="Kufiri vjetor është arritur."
            body="Regjistrime të reja pranohen sërish nga 1 janari."
          />
        ) : (
          <>
            <View
              style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}
              accessibilityLabel="Shuma të zakonshme"
            >
              {QUICK_AMOUNTS.map((value) => (
                <AmountChip
                  key={value}
                  label={formatMoney(value)}
                  selected={typedAmount === value}
                  disabled={value * 100 > roomCents}
                  onPress={() => {
                    setAmountText(String(value));
                    setAmountError("");
                  }}
                />
              ))}
            </View>
            <Field
              ref={amountInput}
              label="Shuma në euro"
              hint={amountHint}
              value={amountText}
              onChangeText={(value) => {
                setAmountText(value);
                if (amountError) setAmountError("");
              }}
              keyboardType="decimal-pad"
              autoComplete="off"
              maxLength={12}
              error={amountError || null}
            />
            <View style={{ gap: space.sm }}>
              <T variant="smallStrong">Sa shpesh</T>
              <Segmented
                label="Sa shpesh"
                options={CADENCES}
                value={cadence}
                onChange={(value) => {
                  setCadence(value);
                  setAmountError("");
                }}
              />
              {cadence === "monthly" ? (
                <T variant="small" ink="muted">
                  Në mjedisin e testimit regjistrohet vetëm kontributi i sotëm, i shënuar si mujor.
                </T>
              ) : null}
            </View>
            {problem ? <Notice tone="accent" title="Kontributi nuk u regjistrua" body={problem} /> : null}
            <Button label="Regjistro kontributin" icon="check" busy={busy} onPress={() => void submit()} />
            <T variant="small" ink="muted" style={{ textAlign: "center" }}>
              Nuk kërkohet kartë dhe nuk lëviz asnjë shumë parash.
            </T>
          </>
        )}
        {saved ? (
          <Notice
            tone="success"
            title={`Kontributi prej ${formatMoney(saved.amount)} u regjistrua.`}
            body={`Asnjë pagesë nuk u krye. Referenca: ${saved.reference}.`}
            action={
              saved.id
                ? { label: "Ndaj dokumentin", onPress: () => void shareReceipt(saved.id, saved.reference) }
                : undefined
            }
          />
        ) : null}
      </Card>

      <Section
        title="Historia"
        action={records.length ? { label: "Ndaj listën (.csv)", onPress: () => void shareList() } : undefined}
      >
        {shareProblem ? <Notice tone="accent" title={shareProblem} /> : null}
        {records.length ? (
          <Card padded={false}>
            {records.map((item, index) => (
              <View key={item.id} style={{ paddingHorizontal: space.lg }}>
                {index ? <Divider /> : null}
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: space.md,
                    paddingVertical: space.md,
                  }}
                >
                  <View style={{ flex: 1, gap: 2 }}>
                    <T variant="bodyStrong">{formatCents(item.amount_cents, { cents: "always" })}</T>
                    <T variant="small" ink="muted">
                      {contributionTypeLabel(item.payment_type)} · {contributionStateLabel(item.status)}
                    </T>
                    <T variant="caption" ink="muted" selectable>
                      {item.transaction_reference} · {formatDateTime(item.created_at, "short")}
                    </T>
                  </View>
                  <Button
                    kind="secondary"
                    compact
                    icon="download"
                    label="Dokumenti"
                    busy={sharing === item.id}
                    disabled={Boolean(sharing) && sharing !== item.id}
                    accessibilityHint={`Ndan dokumentin e kontributit ${item.transaction_reference}`}
                    onPress={() => void shareReceipt(item.id, item.transaction_reference)}
                  />
                </View>
              </View>
            ))}
          </Card>
        ) : (
          <Empty
            art="stenda"
            title="Nuk ke asnjë kontribut të regjistruar."
            body="Këtu gjen referencën, shumën dhe dokumentin e çdo kontributi prove."
          />
        )}
      </Section>
    </Screen>
  );
}

/** A quick amount: a chip that can also be out of reach of what the year still allows. */
function AmountChip({
  label,
  selected,
  disabled,
  onPress,
}: {
  label: string;
  selected: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      style={({ pressed }) => ({
        minHeight: 44,
        minWidth: 72,
        paddingHorizontal: space.lg,
        borderRadius: radius.round,
        borderWidth: 1,
        borderColor: selected ? colors.ink : colors.line,
        backgroundColor: selected ? colors.ink : colors.surface,
        alignItems: "center",
        justifyContent: "center",
        opacity: disabled ? 0.4 : pressed ? 0.75 : 1,
      })}
    >
      <Text
        style={[typeScale.bodyStrong, { color: selected ? colors.paper : colors.ink }]}
        maxFontSizeMultiplier={1.3}
      >
        {label}
      </Text>
    </Pressable>
  );
}
