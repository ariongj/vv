// A new idea for the team of the Centre: category, title and description with the
// limits the data API applies, and who may read it. Text written here waits as a
// draft while the app is open, so closing the sheet by mistake loses nothing.

import * as Haptics from "expo-haptics";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import { type TextInputInstance, View } from "react-native";

import { IDEA_CATEGORIES } from "@/app/api/demo/rules";
import { PortalError } from "@/app/portal/portal-data";
import { formatNumber } from "@/lib/format";

import { isMember, MemberGate, Points } from "~/components/more-ui";
import { openWebPage } from "~/lib/more-share";
import { usePortal } from "~/lib/portal";
import { useAccount } from "~/lib/session";
import { Art } from "~/ui/Art";
import { Button, Card, Chip, Field, Loading, Notice, Radio, Screen, T } from "~/ui/kit";
import { QaBanner } from "~/ui/QaBanner";
import { space, useTheme } from "~/ui/theme";
import { ask } from "~/ui/ask";

// The same limits as the website's form and the data API, so a refusal is the exception.
const TITLE_MIN = 4;
const TITLE_MAX = 120;
const DESCRIPTION_MAX = 2000;

type Category = (typeof IDEA_CATEGORIES)[number];
type Visibility = "team" | "anonymous";
type Fields = "title" | "category" | "description";
type FieldErrors = Partial<Record<Fields, string>>;
type Draft = { title: string; category: Category; description: string; visibility: Visibility };

/** Drafts by account, kept while the app runs; a sent or cancelled idea leaves none. */
const drafts = new Map<string, Draft>();

function validate(title: string, description: string): FieldErrors {
  const errors: FieldErrors = {};
  if (!title) errors.title = "Shkruaj titullin e idesë.";
  else if (title.length < TITLE_MIN || title.length > TITLE_MAX)
    errors.title = `Titulli duhet të ketë ndërmjet ${TITLE_MIN} dhe ${TITLE_MAX} shenjash.`;
  if (!description) errors.description = "Përshkruaj idenë me disa fjali.";
  else if (description.length > DESCRIPTION_MAX)
    errors.description = `Përshkrimi mund të ketë më së shumti ${formatNumber(DESCRIPTION_MAX)} shenja.`;
  return errors;
}

export default function NewIdea() {
  const account = useAccount();
  const { data, loading, act } = usePortal();
  const { colors } = useTheme();
  const [restored] = useState(() => drafts.get(account.userId));
  const [title, setTitle] = useState(restored?.title ?? "");
  const [category, setCategory] = useState<Category>(restored?.category ?? IDEA_CATEGORIES[0]);
  const [description, setDescription] = useState(restored?.description ?? "");
  const [visibility, setVisibility] = useState<Visibility>(restored?.visibility ?? "team");
  const [errors, setErrors] = useState<FieldErrors>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState<{ id: string } | null>(null);
  const sending = useRef(false);
  const descriptionInput = useRef<TextInputInstance>(null);

  useEffect(() => {
    if (sent) return;
    if (title || description) drafts.set(account.userId, { title, category, description, visibility });
    else drafts.delete(account.userId);
  }, [account.userId, sent, title, category, description, visibility]);

  if (loading) return <Loading />;
  if (!isMember(data))
    return (
      <MemberGate
        title="Idetë dhe propozimet"
        art="ideja"
        purpose="Këtu anëtarët i dërgojnë ekipit propozime dhe ndjekin përgjigjen për secilin."
      />
    );

  async function submit() {
    if (sending.current) return;
    const cleanTitle = title.trim();
    const cleanDescription = description.trim();
    const found = validate(cleanTitle, cleanDescription);
    setErrors(found);
    setProblem(null);
    if (Object.keys(found).length) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => undefined);
      return;
    }
    sending.current = true;
    setBusy(true);
    try {
      // An answer with existing: true is the same idea sent a moment ago; it is a success too.
      const answer = await act<{ id?: unknown }>({
        action: "submit_suggestion",
        title: cleanTitle,
        category,
        description: cleanDescription,
        isPrivate: visibility === "team",
        publishAnonymously: visibility === "anonymous",
      });
      drafts.delete(account.userId);
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => undefined);
      setSent({ id: typeof answer.id === "string" ? answer.id : "" });
    } catch (caught) {
      void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => undefined);
      const message =
        caught instanceof PortalError
          ? caught.message
          : "Ideja nuk u dërgua. Teksti yt mbetet këtu; provo përsëri.";
      const field = caught instanceof PortalError ? caught.field : undefined;
      if (field === "title" || field === "category" || field === "description")
        setErrors({ [field]: message });
      else setProblem(message);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }

  function cancel() {
    const leave = () => {
      drafts.delete(account.userId);
      router.back();
    };
    if (!title.trim() && !description.trim()) return leave();
    ask(
      "Ta heqësh idenë?",
      "Teksti që ke shkruar nuk ruhet.",
      { cancel: "Vazhdo të shkruash", confirm: "Hiqe", destructive: true },
      leave,
    );
  }

  if (sent)
    return (
      <Screen>
        <Card padded={false}>
          <Art name="ideja" aspectRatio={2} rounded={0} />
          <View style={{ padding: space.lg, gap: space.md }} accessibilityLiveRegion="polite">
            <T variant="title">Ideja u dërgua.</T>
            <T ink="muted">Ekipi i Qendrës e lexon dhe statusi i saj ndryshon në listën e ideve.</T>
            <Button
              label="Shiko idenë"
              icon="arrowRight"
              onPress={() =>
                router.dismissTo(sent.id ? { pathname: "/ideas", params: { focus: sent.id } } : "/ideas")
              }
            />
            <Button
              kind="secondary"
              label="Shkruaj një ide tjetër"
              icon="plus"
              onPress={() => {
                setTitle("");
                setDescription("");
                setVisibility("team");
                setErrors({});
                setSent(null);
              }}
            />
          </View>
        </Card>
      </Screen>
    );

  const fieldErrors = Object.values(errors).filter(Boolean).length;

  return (
    <Screen keyboard>
      <QaBanner />

      <Card tone="neutral" style={{ gap: space.sm }}>
        <T variant="caption" ink="muted" style={{ textTransform: "uppercase" }}>
          Para se të dërgosh
        </T>
        <T variant="heading">Ideja më e dobishme është konkrete.</T>
        <Points
          items={[
            "Përshkruaj problemin pa përmendur persona me emër.",
            "Trego kujt i ndihmon dhe ku.",
            "Sugjero një hap që mund të realizohet.",
          ]}
        />
      </Card>

      <View style={{ gap: space.sm }}>
        <T variant="smallStrong">Kategoria</T>
        <View
          style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}
          accessibilityLabel="Kategoria"
        >
          {IDEA_CATEGORIES.map((item) => (
            <Chip key={item} label={item} selected={category === item} onPress={() => setCategory(item)} />
          ))}
        </View>
        {errors.category ? (
          <T variant="small" ink="accent">
            {errors.category}
          </T>
        ) : null}
      </View>

      <Field
        label="Titulli"
        hint="Një fjali e shkurtër që e përmbledh idenë."
        value={title}
        onChangeText={(value) => {
          setTitle(value);
          if (errors.title) setErrors((current) => ({ ...current, title: undefined }));
        }}
        maxLength={TITLE_MAX}
        autoComplete="off"
        autoCapitalize="sentences"
        returnKeyType="next"
        submitBehavior="submit"
        onSubmitEditing={() => descriptionInput.current?.focus()}
        error={errors.title}
      />

      <Field
        ref={descriptionInput}
        label="Përshkrimi"
        hint={`${formatNumber(description.length)} nga ${formatNumber(DESCRIPTION_MAX)} shenja. Mos shkruaj emra personash ose të dhëna personale.`}
        value={description}
        onChangeText={(value) => {
          setDescription(value);
          if (errors.description) setErrors((current) => ({ ...current, description: undefined }));
        }}
        maxLength={DESCRIPTION_MAX}
        multiline
        autoCapitalize="sentences"
        error={errors.description}
      />

      <View
        style={{ gap: space.sm }}
        accessibilityRole="radiogroup"
        accessibilityLabel="Kush mund ta lexojë idenë"
      >
        <T variant="smallStrong">Kush mund ta lexojë idenë</T>
        <Radio
          label="Vetëm ekipi i Qendrës"
          hint="Ideja nuk publikohet askund."
          selected={visibility === "team"}
          onPress={() => setVisibility("team")}
        />
        <Radio
          label="Mund të publikohet pa emrin tim"
          hint="Ekipi mund ta ndajë idenë me anëtarët e tjerë, gjithmonë pa identitetin tënd."
          selected={visibility === "anonymous"}
          onPress={() => setVisibility("anonymous")}
        />
        <T variant="small" ink="muted">
          Identiteti yt nuk publikohet kurrë bashkë me idenë. Ekipi i Qendrës sheh kush e dërgoi, që të mund
          të të përgjigjet.
        </T>
      </View>

      {fieldErrors ? <Notice tone="accent" title="Ideja nuk u dërgua. Kontrollo fushat e shënuara." /> : null}
      {problem ? <Notice tone="accent" title="Ideja nuk u dërgua" body={problem} /> : null}

      <View style={{ gap: space.sm }}>
        <Button label="Dërgo idenë" icon="send" busy={busy} onPress={() => void submit()} />
        <Button kind="secondary" label="Anulo" disabled={busy} onPress={cancel} />
      </View>

      <Button
        kind="ghost"
        compact
        icon="globe"
        label="Udhëzimet e komunitetit"
        accessibilityHint="Hapet në shfletues"
        onPress={() => void openWebPage("/legal#conduct", colors)}
      />
    </Screen>
  );
}
