// The sections of the application wizard on a phone, one per step of the website's
// wizard (app/apliko/WizardSteps.tsx and app/apliko/ReviewStep.tsx), with native
// inputs. The answers, the checks and the request all come from the shared model in
// app/apliko/wizard-model.ts; this file only lays the answers out and says what the
// website says next to them.

import * as WebBrowser from "expo-web-browser";
import { type ReactNode, type Ref, useEffect, useRef, useState } from "react";
import {
  Pressable,
  Switch,
  TextInput,
  type TextInputInstance,
  type TextInputProps,
  View,
  type ViewInstance,
} from "react-native";

import {
  ADDRESS_MAX_LENGTH,
  NAME_MAX_LENGTH,
  PREFERRED_LANGUAGES,
  RESIDENCE_COUNTRIES,
} from "@/app/api/demo/rules";
import {
  AMOUNT_CHOICES,
  type AmountChoice,
  amountText,
  birthDateText,
  centerName,
  CHANNELS,
  channelsText,
  CONSENTS,
  CONTRIBUTION_CEILING,
  contributionAmount,
  contributionText,
  CUSTOM_AMOUNT_MAX_LENGTH,
  type FieldKey,
  type FormState,
  maskedIdentifier,
  MUNICIPALITIES,
  normalizedPhone,
  pointName,
  type StepId,
  STEPS,
  stepIndexOf,
  yearlyContribution,
} from "@/app/apliko/wizard-model";
import { BIRTH_DATE_RULE } from "@/lib/birth-date";
import { formatMoney } from "@/lib/format";
import { pointsForMunicipality } from "@/lib/organization";

import { webUrl } from "~/lib/api";
import { Icon, type IconName } from "~/ui/Icon";
import { Badge, Bar, Card, Check, Chip, Divider, Fact, Field, Notice, Radio, Segmented, T } from "~/ui/kit";
import { radius, space, type as typeScale, useTheme } from "~/ui/theme";

/** The line icon of each step, as the website's wizard shows it (app/apliko/step-icons.ts). */
export const STEP_ICONS: Record<StepId, IconName> = {
  personal: "user",
  center: "home",
  channels: "bell",
  contribution: "heart",
  declarations: "shield",
  review: "clipboard",
};

export type Errors = Partial<Record<FieldKey, string>>;
export type Update = <K extends keyof FormState>(key: K, value: FormState[K]) => void;
type AnchorRef = (view: ViewInstance | null) => void;
/** Registers where a field sits, so a failed check can bring its first problem into view. */
export type Anchor = (field: FieldKey) => AnchorRef;

export type StepProps = { form: FormState; errors: Errors; update: Update; anchor: Anchor };

/** Where each field of the wizard sits on the screen; one stable callback per field. */
export function createAnchors() {
  const views = new Map<FieldKey, ViewInstance>();
  const callbacks = new Map<FieldKey, AnchorRef>();
  const ref: Anchor = (field) => {
    let callback = callbacks.get(field);
    if (!callback) {
      callback = (view) => {
        if (view) views.set(field, view);
        else views.delete(field);
      };
      callbacks.set(field, callback);
    }
    return callback;
  };
  return { ref, get: (field: FieldKey) => views.get(field) };
}

/** A thin bar of filled markers, one per step; the current step is said by its name, never by a number. */
export function StepProgress({ stepIndex }: { stepIndex: number }) {
  const { colors } = useTheme();
  return (
    <View
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel="Përparimi i aplikimit"
      accessibilityValue={{ text: STEPS[stepIndex].label }}
      style={{ flexDirection: "row", gap: 4 }}
    >
      {STEPS.map((item, position) => (
        <View
          key={item.id}
          style={{
            flex: 1,
            height: 4,
            borderRadius: 2,
            backgroundColor: position <= stepIndex ? colors.accent : colors.line,
          }}
        />
      ))}
    </View>
  );
}

function GroupHead({ label, hint }: { label: string; hint?: string }) {
  return (
    <View style={{ gap: 4 }}>
      <T variant="smallStrong">{label}</T>
      {hint ? (
        <T variant="small" ink="muted">
          {hint}
        </T>
      ) : null}
    </View>
  );
}

function ErrorLine({ message }: { message?: string | null }) {
  const { colors } = useTheme();
  if (!message) return null;
  return (
    <View style={{ flexDirection: "row", gap: 6, alignItems: "flex-start" }} accessibilityLiveRegion="polite">
      <Icon name="alert" size={16} color={colors.accentInk} />
      <T variant="small" ink="accent" style={{ flex: 1 }}>
        {message}
      </T>
    </View>
  );
}

/** A link to a text of the website, opened in the phone's browser. */
function WebLink({ label, path, icon = "globe" }: { label: string; path: string; icon?: IconName }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => void WebBrowser.openBrowserAsync(webUrl(path)).catch(() => undefined)}
      accessibilityRole="link"
      accessibilityLabel={label}
      accessibilityHint="Hapet në shfletues"
      hitSlop={8}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 6,
        alignSelf: "flex-start",
        minHeight: 36,
        opacity: pressed ? 0.6 : 1,
      })}
    >
      <Icon name={icon} size={16} color={colors.accentInk} />
      <T variant="smallStrong" ink="accent">
        {label}
      </T>
    </Pressable>
  );
}

/** Who the application is for, and the way for an existing member to link instead. */
export function AccountLine({ displayName, email }: { displayName: string; email: string }) {
  return (
    <Card style={{ gap: space.xs }}>
      <T variant="small" ink="muted">
        Po aplikon si
      </T>
      <T variant="bodyStrong">{displayName || email}</T>
      {displayName && email ? (
        <T variant="small" ink="muted">
          {email}
        </T>
      ) : null}
      <View style={{ height: space.sm }} />
      <T variant="small">Je tashmë anëtar? Me numrin e anëtarit e lidh llogarinë pa aplikim të ri.</T>
      <WebLink label="Lidh anëtarësinë ekzistuese" path="/aktivizo" icon="key" />
    </Card>
  );
}

const digits = (value: string, length: number) => value.replace(/\D/g, "").slice(0, length);

/** One part of the birth date: a short field of figures with its own small label. */
function DatePart({
  label,
  value,
  invalid,
  hint,
  inputRef,
  onChangeText,
  ...input
}: Omit<TextInputProps, "style" | "ref"> & {
  label: string;
  invalid: boolean;
  hint: string;
  inputRef: Ref<TextInputInstance>;
}) {
  const { colors } = useTheme();
  const [focused, setFocused] = useState(false);
  return (
    <View style={{ flex: 1, gap: 4 }}>
      <T variant="caption" ink="muted">
        {label}
      </T>
      <TextInput
        ref={inputRef}
        {...input}
        value={value}
        onChangeText={onChangeText}
        keyboardType="number-pad"
        inputMode="numeric"
        accessibilityLabel={`Datëlindja, ${label.toLocaleLowerCase("sq")}`}
        accessibilityHint={hint}
        placeholderTextColor={colors.muted}
        selectionColor={colors.accent}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        maxFontSizeMultiplier={1.6}
        style={[
          typeScale.body,
          {
            color: colors.ink,
            backgroundColor: colors.surface,
            borderWidth: focused || invalid ? 2 : 1,
            borderColor: invalid ? colors.accent : focused ? colors.focus : colors.field,
            borderRadius: radius.lg,
            paddingHorizontal: space.md,
            minHeight: 50,
            textAlign: "center",
          },
        ]}
      />
    </View>
  );
}

function BirthDate({
  form,
  errors,
  update,
  anchor,
  dayRef,
  onDone,
}: StepProps & { dayRef: Ref<TextInputInstance>; onDone: () => void }) {
  const month = useRef<TextInputInstance>(null);
  const year = useRef<TextInputInstance>(null);
  // The day, the month and the year can each be wrong at once; every message shows under the date.
  const message = [errors.birthDay, errors.birthMonth, errors.birthYear].filter(Boolean).join(" ");
  const hint = `Me shifra, për shembull 17 5 1990. ${BIRTH_DATE_RULE}`;
  const place = (view: ViewInstance | null) => {
    anchor("birthDay")(view);
    anchor("birthMonth")(view);
    anchor("birthYear")(view);
  };
  return (
    <View ref={place} style={{ gap: 6 }}>
      <T variant="smallStrong">Datëlindja</T>
      <View style={{ flexDirection: "row", gap: space.sm }}>
        <DatePart
          label="Dita"
          inputRef={dayRef}
          value={form.birthDay}
          invalid={Boolean(errors.birthDay)}
          hint={message || hint}
          maxLength={2}
          autoComplete="birthdate-day"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => month.current?.focus()}
          onChangeText={(text) => {
            const value = digits(text, 2);
            update("birthDay", value);
            // A day that cannot take a second figure moves on by itself.
            if (value.length === 2 || (value.length === 1 && Number(value) > 3)) month.current?.focus();
          }}
        />
        <DatePart
          label="Muaji"
          inputRef={month}
          value={form.birthMonth}
          invalid={Boolean(errors.birthMonth)}
          hint={message || hint}
          maxLength={2}
          autoComplete="birthdate-month"
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => year.current?.focus()}
          onChangeText={(text) => {
            const value = digits(text, 2);
            update("birthMonth", value);
            if (value.length === 2 || (value.length === 1 && Number(value) > 1)) year.current?.focus();
          }}
        />
        <View style={{ flex: 1.4 }}>
          <DatePart
            label="Viti"
            inputRef={year}
            value={form.birthYear}
            invalid={Boolean(errors.birthYear)}
            hint={message || hint}
            maxLength={4}
            autoComplete="birthdate-year"
            returnKeyType="next"
            submitBehavior="submit"
            onSubmitEditing={onDone}
            onChangeText={(text) => update("birthYear", digits(text, 4))}
          />
        </View>
      </View>
      <T variant="small" ink="muted">
        {hint}
      </T>
      <ErrorLine message={message} />
    </View>
  );
}

export function PersonalStep(props: StepProps) {
  const { form, errors, update, anchor } = props;
  const lastName = useRef<TextInputInstance>(null);
  const day = useRef<TextInputInstance>(null);
  const identifier = useRef<TextInputInstance>(null);
  return (
    <Card style={{ gap: space.lg }}>
      <View ref={anchor("firstName")}>
        <Field
          label="Emri"
          value={form.firstName}
          onChangeText={(value) => update("firstName", value)}
          error={errors.firstName}
          autoComplete="given-name"
          textContentType="givenName"
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={NAME_MAX_LENGTH}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => lastName.current?.focus()}
        />
      </View>
      <View ref={anchor("lastName")}>
        <Field
          ref={lastName}
          label="Mbiemri"
          value={form.lastName}
          onChangeText={(value) => update("lastName", value)}
          error={errors.lastName}
          autoComplete="family-name"
          textContentType="familyName"
          autoCapitalize="words"
          autoCorrect={false}
          maxLength={NAME_MAX_LENGTH}
          returnKeyType="next"
          submitBehavior="submit"
          onSubmitEditing={() => day.current?.focus()}
        />
      </View>
      <BirthDate {...props} dayRef={day} onDone={() => identifier.current?.focus()} />
      <View ref={anchor("personalNumber")}>
        <Field
          ref={identifier}
          label="Identifikues testues (opsionale)"
          hint="Fillon me TEST-, për shembull TEST-QA2026. Mos shkruaj numër personal real; ruhen vetëm katër shenjat e fundit."
          value={form.personalNumber}
          onChangeText={(value) => update("personalNumber", value.toUpperCase())}
          error={errors.personalNumber}
          autoComplete="off"
          autoCapitalize="characters"
          autoCorrect={false}
          spellCheck={false}
          maxLength={28}
          returnKeyType="done"
        />
      </View>
    </Card>
  );
}

export function CenterStep({ form, errors, update, anchor }: StepProps) {
  // Changing the municipality replaces the point; say so instead of doing it silently.
  const [pointReplaced, setPointReplaced] = useState(false);
  const points = pointsForMunicipality(form.municipality);
  return (
    <>
      <Card style={{ gap: space.md }}>
        <View ref={anchor("municipality")} style={{ gap: space.md }}>
          <GroupHead
            label="Komuna"
            hint={
              form.municipality
                ? `Aplikimi shkon te ${centerName(form)}.`
                : "Komuna ku jeton përcakton Qendrën që e shqyrton aplikimin."
            }
          />
          <View accessibilityRole="radiogroup" accessibilityLabel="Komuna" style={{ gap: space.sm }}>
            {MUNICIPALITIES.map((item) => (
              <Radio
                key={item}
                label={item}
                selected={form.municipality === item}
                onPress={() => {
                  // Only a change from one chosen municipality to another can replace a chosen point.
                  setPointReplaced(Boolean(form.pointId) && item !== form.municipality);
                  update("municipality", item);
                }}
              />
            ))}
          </View>
          <ErrorLine message={errors.municipality} />
        </View>
      </Card>

      <Card style={{ gap: space.md }}>
        <View ref={anchor("pointId")} style={{ gap: space.md }}>
          <GroupHead
            label="Pika ose lagjja"
            hint={
              pointReplaced
                ? "Lista ndryshoi me komunën e re; zgjidh pikën përsëri."
                : form.municipality
                  ? "Pikat janë emërtime testimi, jo zyra të verifikuara."
                  : "Pikat shfaqen pasi të zgjedhësh komunën."
            }
          />
          {points.length ? (
            <View
              accessibilityRole="radiogroup"
              accessibilityLabel="Pika ose lagjja"
              style={{ gap: space.sm }}
            >
              {points.map((point) => (
                <Radio
                  key={point.id}
                  label={point.name}
                  selected={form.pointId === point.id}
                  onPress={() => {
                    update("pointId", point.id);
                    setPointReplaced(false);
                  }}
                />
              ))}
            </View>
          ) : null}
          <ErrorLine message={errors.pointId} />
        </View>
      </Card>

      <Card style={{ gap: space.lg }}>
        <View ref={anchor("address")}>
          <Field
            label="Adresa e testimit (opsionale)"
            value={form.address}
            onChangeText={(value) => update("address", value)}
            error={errors.address}
            autoComplete="street-address"
            textContentType="fullStreetAddress"
            maxLength={ADDRESS_MAX_LENGTH}
            returnKeyType="done"
          />
        </View>
        <View ref={anchor("country")} style={{ gap: space.sm }}>
          <GroupHead label="Shteti i banimit" />
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Shteti i banimit"
            style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}
          >
            {RESIDENCE_COUNTRIES.map((item) => (
              <Chip
                key={item}
                label={item}
                selected={form.country === item}
                onPress={() => update("country", item)}
              />
            ))}
          </View>
          <ErrorLine message={errors.country} />
        </View>
      </Card>
    </>
  );
}

function ChannelRow({
  title,
  description,
  value,
  onChange,
}: {
  title: string;
  description: string;
  value: boolean;
  onChange: (value: boolean) => void;
}) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={() => onChange(!value)}
      accessibilityRole="switch"
      accessibilityState={{ checked: value }}
      accessibilityLabel={title}
      accessibilityHint={description}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: space.md,
        paddingVertical: space.md,
        minHeight: 56,
        opacity: pressed ? 0.7 : 1,
      })}
    >
      <View style={{ flex: 1, gap: 2 }}>
        <T variant="bodyStrong">{title}</T>
        <T variant="small" ink="muted">
          {description}
        </T>
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: colors.field, true: colors.accent }}
        ios_backgroundColor={colors.field}
        thumbColor={colors.inverseInk}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      />
    </Pressable>
  );
}

export function ChannelsStep({ form, errors, update, anchor }: StepProps) {
  const needsPhone = form.channels.sms || form.channels.phone;
  return (
    <>
      <Card style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
        <View style={{ flex: 1, gap: 2 }}>
          <T variant="bodyStrong">Njoftimet në portal</T>
          <T variant="small" ink="muted">
            Statusi i aplikimit, siguria dhe përgjigjet për kërkesat e tua.
          </T>
        </View>
        <Badge label="Gjithmonë aktive" tone="success" />
      </Card>

      <View style={{ gap: space.sm }}>
        <T variant="smallStrong" accessibilityRole="header">
          Kanale të tjera, vetëm nëse i dëshiron
        </T>
        <Card padded={false} style={{ paddingHorizontal: space.lg, gap: 0 }}>
          {CHANNELS.map((channel, position) => (
            <View key={channel.key}>
              {position ? <Divider /> : null}
              <ChannelRow
                title={channel.label}
                description={channel.description}
                value={form.channels[channel.key]}
                onChange={(value) => update("channels", { ...form.channels, [channel.key]: value })}
              />
            </View>
          ))}
        </Card>
        <T variant="small" ink="muted">
          Asnjë kanal nuk është i ndezur paraprakisht dhe secilin mund ta fikësh në portal. Në këtë mjedis QA
          nuk dërgohet asgjë jashtë portalit; zgjedhjet ruhen vetëm si preferenca.
        </T>
      </View>

      <Card style={{ gap: space.lg }}>
        <View ref={anchor("phone")}>
          <Field
            label={needsPhone ? "Numri i telefonit" : "Numri i telefonit (opsionale)"}
            hint={
              needsPhone
                ? "Nevojitet për SMS ose telefonata. Për shembull +383 44 123 456."
                : "Vetëm numër testimi, për shembull +383 44 123 456."
            }
            value={form.phone}
            onChangeText={(value) => update("phone", value)}
            error={errors.phone}
            keyboardType="phone-pad"
            autoComplete="tel"
            textContentType="telephoneNumber"
            maxLength={24}
            returnKeyType="done"
          />
        </View>
        <View ref={anchor("language")} style={{ gap: space.sm }}>
          <GroupHead
            label="Gjuha e preferuar"
            hint="Ruhet si preferencë për komunikimet; ndërfaqja mbetet në shqip."
          />
          <View
            accessibilityRole="radiogroup"
            accessibilityLabel="Gjuha e preferuar"
            style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}
          >
            {PREFERRED_LANGUAGES.map((item) => (
              <Chip
                key={item}
                label={item}
                selected={form.language === item}
                onPress={() => update("language", item)}
              />
            ))}
          </View>
          <ErrorLine message={errors.language} />
        </View>
      </Card>
    </>
  );
}

const amountLabel = (choice: AmountChoice) =>
  choice === "none" ? "Pa kontribut" : choice === "custom" ? "Shumë tjetër" : formatMoney(Number(choice));

const amountHint = (choice: AmountChoice) =>
  choice === "none" ? "Vazhdo pa pagesë" : choice === "custom" ? "Euro të plota" : "Kontribut vullnetar";

export function ContributionStep({ form, errors, update, anchor }: StepProps) {
  const custom = useRef<TextInputInstance>(null);
  const focusCustom = useRef(false);
  const yearly = yearlyContribution(form);
  const over = yearly > CONTRIBUTION_CEILING;

  // Choosing "another amount" continues in its field.
  useEffect(() => {
    if (form.amount === "custom" && focusCustom.current) custom.current?.focus();
    focusCustom.current = false;
  }, [form.amount]);

  return (
    <>
      <Notice
        tone="success"
        icon="heart"
        title="Të drejtat nuk varen nga pagesa."
        body="Çdo anëtar ka të njëjtat të drejta statutore, me ose pa kontribut."
      />
      <Card style={{ gap: space.lg }}>
        <View ref={anchor("amount")} style={{ gap: space.md }}>
          <GroupHead label="Shuma" />
          <View accessibilityRole="radiogroup" accessibilityLabel="Shuma" style={{ gap: space.sm }}>
            {AMOUNT_CHOICES.map((choice) => (
              <Radio
                key={choice}
                label={amountLabel(choice)}
                hint={amountHint(choice)}
                selected={form.amount === choice}
                onPress={() => {
                  if (choice === "custom") focusCustom.current = true;
                  update("amount", choice);
                }}
              />
            ))}
          </View>
          <ErrorLine message={errors.amount} />
        </View>

        {form.amount === "custom" ? (
          <View ref={anchor("custom")}>
            <Field
              ref={custom}
              label="Shuma në euro"
              hint="Vetëm euro të plota, për shembull 15. Shumat me cent pranohen te Donacionet, jo këtu."
              value={form.custom}
              onChangeText={(value) => update("custom", amountText(value))}
              error={errors.custom}
              keyboardType="number-pad"
              inputMode="numeric"
              autoComplete="off"
              maxLength={CUSTOM_AMOUNT_MAX_LENGTH}
              returnKeyType="done"
            />
          </View>
        ) : null}

        {form.amount !== "none" ? (
          <View style={{ gap: space.sm }}>
            <T variant="smallStrong">Sa shpesh</T>
            <Segmented
              label="Sa shpesh"
              value={form.cadence}
              onChange={(value) => update("cadence", value)}
              options={[
                { value: "monthly", label: "Çdo muaj" },
                { value: "one_time", label: "Një herë" },
              ]}
            />
          </View>
        ) : null}
      </Card>

      <Card tone={over ? "accent" : undefined}>
        <View style={{ flexDirection: "row", alignItems: "baseline", gap: space.md }}>
          <T variant="small" ink="muted" style={{ flex: 1 }}>
            Në një vit
          </T>
          <T variant="bodyStrong">
            {formatMoney(yearly)} nga {formatMoney(CONTRIBUTION_CEILING)}
          </T>
        </View>
        <Bar
          value={yearly / CONTRIBUTION_CEILING}
          tone={over ? "accent" : "success"}
          label={`Në një vit ${formatMoney(yearly)} nga kufiri ${formatMoney(CONTRIBUTION_CEILING)}`}
        />
        <T variant="small" ink="muted">
          Kufiri vjetor prej {formatMoney(CONTRIBUTION_CEILING)} është vlerë testimi. Aplikacioni nuk merr
          pagesë: zgjedhja ruhet vetëm si premtim në aplikim.
        </T>
      </Card>
    </>
  );
}

export function DeclarationsStep({ form, errors, update, anchor }: StepProps) {
  return (
    <>
      <Notice
        tone="warning"
        icon="shield"
        title="Njoftim për mjedisin QA."
        body="Anëtarësimi në një parti zbulon bindje politike, që është kategori e veçantë e të dhënave. Teksti përfundimtar i deklaratave miratohet nga juristët dhe zyrtari i privatësisë para lansimit."
      />
      {CONSENTS.map((consent) => (
        <Card key={consent.key}>
          <View ref={anchor(consent.key)} style={{ gap: space.xs }}>
            <Check
              label={consent.statement}
              hint={consent.detail}
              checked={form[consent.key]}
              onChange={(checked) => update(consent.key, checked)}
              error={errors[consent.key]}
            />
            {consent.document ? (
              <View style={{ paddingLeft: 24 + space.md }}>
                <WebLink label={consent.document.label} path={consent.document.href} icon="document" />
              </View>
            ) : null}
          </View>
        </Card>
      ))}
      <T variant="small" ink="muted">
        Me aplikimin ruhen versioni i tekstit, koha dhe mënyra e konfirmimit. Deklaratat nuk mbahen mend në
        këtë pajisje: po e mbylle aplikimin pa e dërguar, i konfirmon përsëri.
      </T>
    </>
  );
}

function EditLink({
  step,
  onEdit,
  disabled,
}: {
  step: StepId;
  onEdit: (step: StepId) => void;
  disabled: boolean;
}) {
  const { colors } = useTheme();
  const details = STEPS[stepIndexOf(step)];
  return (
    <Pressable
      onPress={() => onEdit(step)}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={details.edit}
      accessibilityState={{ disabled }}
      hitSlop={10}
      style={({ pressed }) => ({
        flexDirection: "row",
        alignItems: "center",
        gap: 4,
        minHeight: 36,
        paddingLeft: space.sm,
        opacity: disabled ? 0.45 : pressed ? 0.6 : 1,
      })}
    >
      <Icon name="pencil" size={16} color={colors.accentInk} />
      <T variant="smallStrong" ink="accent">
        Ndrysho
      </T>
    </Pressable>
  );
}

function ReviewGroup({
  step,
  icon,
  title,
  onEdit,
  disabled,
  children,
}: {
  step?: StepId;
  icon: IconName;
  title: string;
  onEdit?: (step: StepId) => void;
  disabled: boolean;
  children: ReactNode;
}) {
  const { colors } = useTheme();
  return (
    <Card style={{ gap: space.md }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm }}>
        <Icon name={icon} size={18} color={colors.muted} />
        <T variant="heading" accessibilityRole="header" style={{ flex: 1 }}>
          {title}
        </T>
        {step && onEdit ? <EditLink step={step} onEdit={onEdit} disabled={disabled} /> : null}
      </View>
      {children}
    </Card>
  );
}

function Note({ children }: { children: ReactNode }) {
  return (
    <T variant="small" ink="muted">
      {children}
    </T>
  );
}

/**
 * Everything that will be sent, read back in the words of the form. Each group opens its
 * step, and that step returns here.
 */
export function ReviewStep({
  form,
  account,
  onEdit,
  disabled,
}: {
  form: FormState;
  account: { displayName: string; email: string };
  onEdit: (step: StepId) => void;
  disabled: boolean;
}) {
  const { colors } = useTheme();
  const amount = contributionAmount(form) ?? 0;
  const phone = normalizedPhone(form.phone);
  const label = (id: StepId) => STEPS[stepIndexOf(id)].label;
  return (
    <>
      <ReviewGroup icon="key" title="Llogaria" disabled={disabled}>
        <View style={{ gap: 2 }}>
          <Fact label="Aplikimi lidhet me" value={account.displayName || account.email} />
          {account.displayName && account.email ? <Note>{account.email}</Note> : null}
        </View>
      </ReviewGroup>

      <ReviewGroup
        step="personal"
        icon={STEP_ICONS.personal}
        title={label("personal")}
        onEdit={onEdit}
        disabled={disabled}
      >
        <Fact label="Emri dhe mbiemri" value={`${form.firstName.trim()} ${form.lastName.trim()}`} />
        <Fact label="Datëlindja" value={birthDateText(form)} />
        <View style={{ gap: 2 }}>
          <Fact label="Identifikues testues" value={maskedIdentifier(form.personalNumber)} />
          {form.personalNumber.trim() ? <Note>Ruhen vetëm katër shenjat e fundit.</Note> : null}
        </View>
      </ReviewGroup>

      <ReviewGroup
        step="center"
        icon={STEP_ICONS.center}
        title={label("center")}
        onEdit={onEdit}
        disabled={disabled}
      >
        <Fact label="Komuna" value={form.municipality || "—"} />
        <Fact label="Qendra" value={centerName(form)} />
        <Fact label="Pika ose lagjja" value={pointName(form)} />
        <Fact label="Adresa e testimit" value={form.address.trim() || "Nuk u shkrua"} />
        <Fact label="Shteti i banimit" value={form.country} />
      </ReviewGroup>

      <ReviewGroup
        step="channels"
        icon={STEP_ICONS.channels}
        title={label("channels")}
        onEdit={onEdit}
        disabled={disabled}
      >
        <Fact label="Kanalet" value={channelsText(form)} />
        <Fact label="Numri i telefonit" value={phone || "Nuk u shkrua"} />
        <Fact label="Gjuha e preferuar" value={form.language} />
      </ReviewGroup>

      <ReviewGroup
        step="contribution"
        icon={STEP_ICONS.contribution}
        title={label("contribution")}
        onEdit={onEdit}
        disabled={disabled}
      >
        <View style={{ gap: 2 }}>
          <Fact label="Zgjedhja" value={contributionText(form)} />
          <Note>
            {amount
              ? "Premtim vullnetar; në këtë mjedis nuk merret pagesë."
              : "Asnjë ndikim në aplikim ose në të drejtat e anëtarit."}
          </Note>
        </View>
        {amount ? (
          <Fact
            label="Në një vit"
            value={`${formatMoney(yearlyContribution(form))} nga kufiri ${formatMoney(CONTRIBUTION_CEILING)}`}
          />
        ) : null}
      </ReviewGroup>

      <ReviewGroup
        step="declarations"
        icon={STEP_ICONS.declarations}
        title={label("declarations")}
        onEdit={onEdit}
        disabled={disabled}
      >
        {CONSENTS.map((consent) => {
          const given = form[consent.key];
          return (
            <View
              key={consent.key}
              accessible
              accessibilityLabel={`${given ? "E konfirmuar" : "E pakonfirmuar"}: ${consent.statement}`}
              style={{ flexDirection: "row", gap: space.sm, alignItems: "flex-start" }}
            >
              <Icon
                name={given ? "check" : "alert"}
                size={18}
                color={given ? colors.successInk : colors.accentInk}
                strokeWidth={2.25}
              />
              <T variant="small" style={{ flex: 1 }}>
                {consent.statement}
              </T>
            </View>
          );
        })}
      </ReviewGroup>

      <Note>
        Ruhen të dhënat e mësipërme, deklaratat me kohën e tyre dhe një referencë e aplikimit. Vendimin e merr
        një person i autorizuar i Qendrës së zgjedhur.
      </Note>
    </>
  );
}
