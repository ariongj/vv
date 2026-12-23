// A new member account: name, a reserved example address and a strong password,
// checked with the same rules the server applies before anything is sent.

import { router } from "expo-router";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, type TextInputInstance, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { emailError, namePartError, newPasswordError, PASSWORD_RULES } from "@/app/components/accountAccess";
import { PortalError } from "@/app/portal/portal-data";

import { useSession } from "~/lib/session";
import { Icon } from "~/ui/Icon";
import { Button, Field, Notice, Screen, T } from "~/ui/kit";
import { QaBanner } from "~/ui/QaBanner";
import { space, useTheme } from "~/ui/theme";

type FieldName = "firstName" | "lastName" | "email" | "password";

export default function Register() {
  const { register } = useSession();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  // iOS adds the height of the status bar to the scroll view itself; Android leaves it to the screen.
  const top = Platform.OS === "ios" ? 0 : insets.top;
  const [form, setForm] = useState({ firstName: "", lastName: "", email: "", password: "" });
  const [errors, setErrors] = useState<Partial<Record<FieldName, string>>>({});
  const [problem, setProblem] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const lastNameRef = useRef<TextInputInstance>(null);
  const emailRef = useRef<TextInputInstance>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  const set = (name: FieldName) => (value: string) => {
    setForm((current) => ({ ...current, [name]: value }));
    setErrors((current) => ({ ...current, [name]: undefined }));
  };

  async function submit() {
    if (busy) return;
    const found: Partial<Record<FieldName, string>> = {};
    const first = namePartError(form.firstName, "Emri");
    const last = namePartError(form.lastName, "Mbiemri");
    const email = emailError(form.email);
    const password = newPasswordError(form.password);
    if (first) found.firstName = first;
    if (last) found.lastName = last;
    if (email) found.email = email;
    if (password) found.password = password;
    setErrors(found);
    setProblem(null);
    if (Object.keys(found).length) return;
    setBusy(true);
    try {
      await register(form);
    } catch (caught) {
      const error =
        caught instanceof PortalError ? caught : new PortalError("Llogaria nuk u krijua. Provo përsëri.");
      if (error.field && ["firstName", "lastName", "email", "password"].includes(error.field))
        setErrors({ [error.field]: error.message });
      else setProblem(error.message);
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen keyboard contentStyle={{ paddingTop: top + space.md }}>
        <View style={{ alignItems: "flex-start" }}>
          <Button kind="ghost" compact icon="undo" label="Kthehu te kyçja" onPress={() => router.back()} />
        </View>
        <QaBanner />
        <View style={{ gap: space.sm }}>
          <T variant="display">Krijo llogari</T>
          <T ink="muted">
            Me llogarinë aplikon për anëtarësi, ndjek takimet dhe merr pjesë në konsultime. Përdor vetëm të
            dhëna fiktive.
          </T>
        </View>
        {problem ? <Notice tone="accent" title={problem} /> : null}
        <View style={{ gap: space.md }}>
          <Field
            label="Emri"
            value={form.firstName}
            onChangeText={set("firstName")}
            autoComplete="given-name"
            textContentType="givenName"
            returnKeyType="next"
            onSubmitEditing={() => lastNameRef.current?.focus()}
            error={errors.firstName}
          />
          <Field
            ref={lastNameRef}
            label="Mbiemri"
            value={form.lastName}
            onChangeText={set("lastName")}
            autoComplete="family-name"
            textContentType="familyName"
            returnKeyType="next"
            onSubmitEditing={() => emailRef.current?.focus()}
            error={errors.lastName}
          />
          <Field
            ref={emailRef}
            label="Email"
            hint="Llogaritë e testimit përdorin adresa që mbarojnë me @example.com."
            value={form.email}
            onChangeText={set("email")}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            keyboardType="email-address"
            textContentType="username"
            returnKeyType="next"
            placeholder="emri@example.com"
            onSubmitEditing={() => passwordRef.current?.focus()}
            error={errors.email}
          />
          <Field
            ref={passwordRef}
            label="Fjalëkalimi"
            value={form.password}
            onChangeText={set("password")}
            secureTextEntry
            autoComplete="new-password"
            textContentType="newPassword"
            returnKeyType="go"
            onSubmitEditing={() => void submit()}
            error={errors.password}
          />
          <View style={{ gap: 6 }} accessibilityLabel="Kërkesat e fjalëkalimit">
            {PASSWORD_RULES.map((rule) => {
              const met = rule.met(form.password);
              return (
                <View key={rule.id} style={{ flexDirection: "row", gap: space.sm, alignItems: "center" }}>
                  <Icon
                    name={met ? "check" : "dot"}
                    size={16}
                    color={met ? colors.successInk : colors.muted}
                    strokeWidth={2}
                  />
                  <T variant="small" ink={met ? "success" : "muted"}>
                    {rule.label}
                  </T>
                </View>
              );
            })}
          </View>
          <Button label="Krijo llogarinë" icon="check" busy={busy} onPress={() => void submit()} />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
