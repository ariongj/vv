// Signing in as a member. Staff accounts work in the browser console only, and the
// server refuses them here with a sentence that says so.

import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useRef, useState } from "react";
import { KeyboardAvoidingView, Platform, type TextInputInstance, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

import { PortalError } from "@/app/portal/portal-data";

import { webUrl } from "~/lib/api";
import { useSession } from "~/lib/session";
import { Art } from "~/ui/Art";
import { Button, Field, Notice, Screen, T } from "~/ui/kit";
import { QaBanner } from "~/ui/QaBanner";
import { space } from "~/ui/theme";

export default function SignIn() {
  const { session, signIn } = useSession();
  const insets = useSafeAreaInsets();
  // iOS adds the height of the status bar to the scroll view itself; Android leaves it to the screen.
  const top = Platform.OS === "ios" ? 0 : insets.top;
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<{ message: string; field?: string; staff?: boolean } | null>(null);
  const passwordRef = useRef<TextInputInstance>(null);
  const notice = session.status === "signedOut" ? session.notice : undefined;

  async function submit() {
    if (busy) return;
    if (!email.trim()) return setProblem({ message: "Shkruaj emailin.", field: "email" });
    if (!password) return setProblem({ message: "Shkruaj fjalëkalimin.", field: "password" });
    setBusy(true);
    setProblem(null);
    try {
      await signIn(email, password);
    } catch (caught) {
      const error =
        caught instanceof PortalError ? caught : new PortalError("Kyçja nuk përfundoi. Provo përsëri.");
      setProblem({ message: error.message, field: error.field, staff: error.code === "staff_in_browser" });
      setBusy(false);
    }
  }

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
      <Screen keyboard contentStyle={{ paddingTop: top + space.lg }}>
        <QaBanner />
        <Art name="qendra" aspectRatio={16 / 10} />
        <View style={{ gap: space.sm }}>
          <T variant="display">Mirë se erdhe</T>
          <T ink="muted">
            Kyçu me llogarinë tënde të anëtarit për takimet, votimet, kërkesat dhe njoftimet e Qendrës.
          </T>
        </View>

        {notice ? <Notice tone="warning" title={notice} /> : null}
        {problem && !problem.field ? (
          <Notice
            tone="accent"
            title={problem.message}
            action={
              problem.staff
                ? {
                    label: "Hap konsolën në shfletues",
                    onPress: () => void WebBrowser.openBrowserAsync(webUrl("/admin")),
                  }
                : undefined
            }
          />
        ) : null}

        <View style={{ gap: space.md }}>
          <Field
            label="Email"
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoCorrect={false}
            autoComplete="email"
            keyboardType="email-address"
            textContentType="username"
            returnKeyType="next"
            placeholder="emri@example.com"
            onSubmitEditing={() => passwordRef.current?.focus()}
            error={problem?.field === "email" ? problem.message : null}
          />
          <Field
            ref={passwordRef}
            label="Fjalëkalimi"
            value={password}
            onChangeText={setPassword}
            secureTextEntry
            autoComplete="current-password"
            textContentType="password"
            returnKeyType="go"
            onSubmitEditing={() => void submit()}
            error={problem?.field === "password" ? problem.message : null}
          />
          <Button label="Kyçu" icon="enter" busy={busy} onPress={() => void submit()} />
        </View>

        <View style={{ gap: space.sm, alignItems: "center" }}>
          <T variant="small" ink="muted">
            Nuk ke llogari ende?
          </T>
          <Button
            kind="secondary"
            label="Krijo llogari"
            icon="plus"
            onPress={() => router.push("/register")}
            style={{ alignSelf: "stretch" }}
          />
        </View>

        <T variant="small" ink="muted" style={{ textAlign: "center" }}>
          Llogaritë e ekipit hyjnë në konsolën e administratës nga shfletuesi. Aplikacioni është vetëm për
          anëtarët.
        </T>
      </Screen>
    </KeyboardAvoidingView>
  );
}
