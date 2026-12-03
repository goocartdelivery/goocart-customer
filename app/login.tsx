import { useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  Image as RNImage,
  useWindowDimensions,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { router, useLocalSearchParams, type Href } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { useAuthStore } from "@/store/useAuthStore";
import { ApiError } from "@/services/apiClient";

// eslint-disable-next-line @typescript-eslint/no-require-imports
const logoFull = require("../assets/images/logo-full.png");
// eslint-disable-next-line @typescript-eslint/no-require-imports
const heroImage = require("../assets/images/login_hero_image.webp");

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RE = /^\+?[0-9]{7,15}$/;
const USERNAME_RE = /^[a-zA-Z0-9_.]{3,30}$/;

const BRAND_ORANGE = "#F4512A";
const BRAND_ORANGE_SOFT = "#FFF4F0";
const DARK_TEXT = "#1A1A2E";
const MUTED_TEXT = "#6B6B78";
const BORDER = "#EBEAED";

type Mode = "otp" | "login" | "signup";

export default function LoginScreen() {
  const params = useLocalSearchParams<{ returnTo?: string }>();
  const returnTo = params.returnTo && typeof params.returnTo === "string" ? params.returnTo : "/(tabs)/home";
  const { width } = useWindowDimensions();
  const isCompact = width < 380;

  const [mode, setMode] = useState<Mode>("otp");

  const [name, setName] = useState("");
  const [username, setUsername] = useState("");
  const [identifier, setIdentifier] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [otpPhone, setOtpPhone] = useState("");

  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const signIn = useAuthStore((s) => s.signIn);
  const signUp = useAuthStore((s) => s.signUp);
  const requestOtp = useAuthStore((s) => s.requestOtp);

  const goToApp = () => router.replace(returnTo as Href);
  const continueAsGuest = () => router.replace("/(tabs)/home");

  const clearPasswords = () => {
    setPassword("");
    setConfirmPassword("");
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setError("");
    // Never carry a typed password across OTP / sign-in / sign-up.
    clearPasswords();
  };

  const handleRequestOtp = async () => {
    setError("");
    const targetPhone = otpPhone.trim();
    if (!targetPhone) return setError("Enter your mobile number.");
    if (!PHONE_RE.test(targetPhone.replace(/[\s-]/g, ""))) {
      return setError("Enter a valid 10-digit mobile number.");
    }

    setBusy(true);
    try {
      const res = await requestOtp(targetPhone, "LOGIN");
      if (res.invisibleVerified) {
        // Invisible OTP already verified the number — exchange for a session.
        const verifyOtp = useAuthStore.getState().verifyOtp;
        try {
          await verifyOtp(targetPhone, "LOGIN", "");
          router.replace((returnTo || "/(tabs)/home") as any);
          return;
        } catch (e: any) {
          if (e?.message === "NEW_USER") {
            router.replace({
              pathname: "/complete-profile",
              params: { returnTo, name: "" },
            } as any);
            return;
          }
          throw e;
        }
      }
      if (res.delivered || res.message) {
        router.push({
          pathname: "/otp-verify",
          params: {
            phone: targetPhone,
            purpose: "LOGIN",
            returnTo,
          },
        });
      } else {
        setError("Could not send verification code. Please try again.");
      }
    } catch (e: any) {
      if (__DEV__) console.warn("[login] OTP request failed:", e);
      if (e instanceof ApiError) setError(e.message);
      else if (e instanceof Error && e.message) setError(e.message);
      else if (typeof e?.message === "string") setError(e.message);
      else setError("Could not send verification code. Please check your connection and try again.");
    } finally {
      setBusy(false);
    }
  };

  const submitPasswordAuth = async () => {
    setError("");
    if (password.length < 8) return setError("Password must be at least 8 characters.");
    if (mode === "signup") {
      if (name.trim().length < 2) return setError("Enter your full name.");
      if (!USERNAME_RE.test(username.trim()))
        return setError("Username must be 3–30 letters, numbers, dots or underscores.");
      if (!EMAIL_RE.test(email.trim())) return setError("Enter a valid email address.");
      if (!PHONE_RE.test(phone.trim())) return setError("Enter a valid mobile number.");
      if (password !== confirmPassword) return setError("Passwords do not match.");
    } else {
      const id = identifier.trim();
      if (!id) return setError("Enter your email, phone number or username.");
    }

    setBusy(true);
    try {
      if (mode === "signup")
        await signUp({
          email: email.trim(),
          phone: phone.trim(),
          username: username.trim().toLowerCase(),
          password,
          name: name.trim(),
        });
      else await signIn(identifier.trim(), password);
      clearPasswords();
      goToApp();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={["top", "left", "right"]}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={Platform.OS === "ios" ? 8 : 0}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode={Platform.OS === "ios" ? "interactive" : "on-drag"}
          showsVerticalScrollIndicator={false}
          bounces={false}
          alwaysBounceVertical={false}
          overScrollMode="never"
        >
          {/* Header */}
          <View style={styles.header}>
            <RNImage source={logoFull} style={styles.logoImage} resizeMode="contain" />
            <Pressable onPress={continueAsGuest} hitSlop={10} style={styles.skipButton}>
              <Text style={styles.skipText}>Skip</Text>
            </Pressable>
          </View>

          {/* Hero — stacked so copy never clips */}
          <View style={styles.hero}>
            <View style={styles.heroArt}>
              <View style={styles.heroBlob} />
              <RNImage source={heroImage} style={styles.heroImage} resizeMode="contain" />
            </View>
            <Text style={[styles.heroHeading, isCompact && styles.heroHeadingCompact]} numberOfLines={2}>
              One app for all your needs
            </Text>
            <Text style={styles.heroSubtitle} numberOfLines={2}>
              Food, grocery, mart, taxi and more — faster & closer.
            </Text>
          </View>

          {/* Auth form */}
          <View style={styles.formBlock}>
            {mode === "otp" ? (
              <>
                <Text style={styles.formTitle}>Enter your mobile number</Text>
                <Text style={styles.formHint}>We’ll send a 6-digit verification code</Text>

                <View style={styles.phoneField}>
                  <View style={styles.countryChip}>
                    <Text style={styles.flagEmoji}>🇮🇳</Text>
                    <Text style={styles.countryCode}>+91</Text>
                  </View>
                  <View style={styles.phoneDivider} />
                  <TextInput
                    style={styles.phoneInput}
                    placeholder="10-digit mobile number"
                    placeholderTextColor={MUTED_TEXT}
                    value={otpPhone}
                    onChangeText={(t) => setOtpPhone(t.replace(/[^\d]/g, "").slice(0, 10))}
                    keyboardType="phone-pad"
                    maxLength={10}
                    textContentType="telephoneNumber"
                    autoComplete="tel"
                  />
                </View>

                {error ? <Text style={styles.errorText}>{error}</Text> : null}

                <Pressable
                  style={({ pressed }) => [
                    styles.primaryButton,
                    pressed && styles.primaryButtonPressed,
                    busy && styles.primaryButtonDisabled,
                  ]}
                  onPress={() => void handleRequestOtp()}
                  disabled={busy}
                >
                  <Text style={styles.primaryButtonText}>
                    {busy ? "Sending code…" : "Continue"}
                  </Text>
                  {!busy ? <Ionicons name="arrow-forward" size={18} color="#FFFFFF" /> : null}
                </Pressable>

                <Pressable style={styles.altLink} onPress={() => switchMode("login")}>
                  <Text style={styles.altLinkText}>Sign in with password instead</Text>
                </Pressable>
              </>
            ) : (
              <>
                <Text style={styles.formTitle}>
                  {mode === "signup" ? "Create your account" : "Welcome back"}
                </Text>
                <Text style={styles.formHint}>
                  {mode === "signup"
                    ? "Fill in your details to get started"
                    : "Sign in with your email, phone or username"}
                </Text>

                <View style={styles.fields}>
                  {mode === "login" ? (
                    <TextInput
                      style={styles.field}
                      placeholder="Email / phone / username"
                      placeholderTextColor={MUTED_TEXT}
                      value={identifier}
                      onChangeText={setIdentifier}
                      autoCapitalize="none"
                      keyboardType="email-address"
                    />
                  ) : (
                    <>
                      <TextInput
                        style={styles.field}
                        placeholder="Full name"
                        placeholderTextColor={MUTED_TEXT}
                        value={name}
                        onChangeText={setName}
                        autoCapitalize="words"
                      />
                      <TextInput
                        style={styles.field}
                        placeholder="Username"
                        placeholderTextColor={MUTED_TEXT}
                        value={username}
                        onChangeText={setUsername}
                        autoCapitalize="none"
                      />
                      <TextInput
                        style={styles.field}
                        placeholder="Mobile number"
                        placeholderTextColor={MUTED_TEXT}
                        value={phone}
                        onChangeText={setPhone}
                        keyboardType="phone-pad"
                      />
                      <TextInput
                        style={styles.field}
                        placeholder="Email address"
                        placeholderTextColor={MUTED_TEXT}
                        value={email}
                        onChangeText={setEmail}
                        keyboardType="email-address"
                        autoCapitalize="none"
                      />
                    </>
                  )}

                  <PasswordField
                    key={`${mode}-password`}
                    value={password}
                    onChangeText={setPassword}
                    placeholder="Password"
                    newPassword={mode === "signup"}
                  />
                  {mode === "signup" ? (
                    <PasswordField
                      key={`${mode}-confirm`}
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      placeholder="Confirm password"
                      newPassword
                    />
                  ) : null}
                </View>

                {error ? <Text style={styles.errorText}>{error}</Text> : null}

                <Pressable
                  style={({ pressed }) => [
                    styles.primaryButton,
                    pressed && styles.primaryButtonPressed,
                    busy && styles.primaryButtonDisabled,
                  ]}
                  onPress={() => void submitPasswordAuth()}
                  disabled={busy}
                >
                  <Text style={styles.primaryButtonText}>
                    {busy ? "Please wait…" : mode === "signup" ? "Create account" : "Sign in"}
                  </Text>
                </Pressable>

                <Pressable
                  style={styles.altLink}
                  onPress={() => switchMode(mode === "signup" ? "login" : "signup")}
                >
                  <Text style={styles.altLinkText}>
                    {mode === "signup"
                      ? "Already have an account? Sign in"
                      : "New to Goocart? Create an account"}
                  </Text>
                </Pressable>

                <Pressable style={styles.altLink} onPress={() => switchMode("otp")}>
                  <Text style={styles.altLinkMuted}>← Back to phone login</Text>
                </Pressable>
              </>
            )}
          </View>

          <View style={styles.spacer} />

          {/* Guest + legal */}
          <View style={styles.footer}>
            <Pressable
              style={({ pressed }) => [styles.guestLink, pressed && { opacity: 0.7 }]}
              onPress={continueAsGuest}
            >
              <Text style={styles.guestLinkText}>Continue as guest</Text>
            </Pressable>
            <Text style={styles.legalText}>
              By continuing, you agree to our{" "}
              <Text style={styles.legalLink}>Terms of Service</Text> and{" "}
              <Text style={styles.legalLink}>Privacy Policy</Text>.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function PasswordField({
  value,
  onChangeText,
  placeholder,
  newPassword = false,
}: {
  value: string;
  onChangeText: (t: string) => void;
  placeholder: string;
  newPassword?: boolean;
}) {
  const [visible, setVisible] = useState(false);
  return (
    <View style={styles.passwordWrap}>
      <TextInput
        style={[styles.field, styles.passwordInput]}
        placeholder={placeholder}
        placeholderTextColor={MUTED_TEXT}
        value={value}
        onChangeText={onChangeText}
        secureTextEntry={!visible}
        autoCapitalize="none"
        autoCorrect={false}
        autoComplete={newPassword ? "new-password" : "password"}
        textContentType={newPassword ? "newPassword" : "password"}
        passwordRules={newPassword ? "minlength: 8;" : undefined}
      />
      <Pressable style={styles.eyeBtn} hitSlop={8} onPress={() => setVisible((v) => !v)}>
        <Ionicons name={visible ? "eye-off-outline" : "eye-outline"} size={18} color={MUTED_TEXT} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#FFFFFF" },
  flex: { flex: 1 },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 28,
  },

  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 36,
  },
  logoImage: {
    height: 28,
    width: 28 * (960 / 161),
  },
  skipButton: {
    paddingHorizontal: 4,
    paddingVertical: 6,
  },
  skipText: {
    fontSize: 15,
    fontWeight: "600",
    color: MUTED_TEXT,
  },

  hero: {
    alignItems: "center",
    marginTop: 20,
    marginBottom: 8,
  },
  heroArt: {
    width: 200,
    height: 140,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 16,
  },
  heroBlob: {
    position: "absolute",
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: BRAND_ORANGE_SOFT,
  },
  heroImage: {
    width: 200,
    height: 150,
  },
  heroHeading: {
    fontSize: 26,
    fontWeight: "800",
    color: DARK_TEXT,
    textAlign: "center",
    letterSpacing: -0.5,
    lineHeight: 32,
    paddingHorizontal: 8,
  },
  heroHeadingCompact: {
    fontSize: 23,
    lineHeight: 28,
  },
  heroSubtitle: {
    marginTop: 8,
    fontSize: 14,
    fontWeight: "400",
    color: MUTED_TEXT,
    textAlign: "center",
    lineHeight: 20,
    paddingHorizontal: 12,
  },

  formBlock: {
    marginTop: 28,
  },
  formTitle: {
    fontSize: 18,
    fontWeight: "800",
    color: DARK_TEXT,
    letterSpacing: -0.2,
  },
  formHint: {
    marginTop: 6,
    marginBottom: 18,
    fontSize: 13,
    fontWeight: "400",
    color: MUTED_TEXT,
    lineHeight: 18,
  },

  phoneField: {
    flexDirection: "row",
    alignItems: "center",
    height: 54,
    borderWidth: 1.5,
    borderColor: BORDER,
    borderRadius: 14,
    backgroundColor: "#FFFFFF",
    paddingHorizontal: 12,
  },
  countryChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingRight: 4,
  },
  flagEmoji: { fontSize: 18 },
  countryCode: {
    fontSize: 15,
    fontWeight: "700",
    color: DARK_TEXT,
  },
  phoneDivider: {
    width: 1,
    height: 22,
    backgroundColor: BORDER,
    marginHorizontal: 12,
  },
  phoneInput: {
    flex: 1,
    fontSize: 16,
    fontWeight: "500",
    color: DARK_TEXT,
    height: 54,
    padding: 0,
  },

  fields: {
    gap: 12,
    marginBottom: 4,
  },
  field: {
    height: 52,
    borderWidth: 1.5,
    borderColor: BORDER,
    borderRadius: 14,
    paddingHorizontal: 14,
    fontSize: 15,
    fontWeight: "500",
    color: DARK_TEXT,
    backgroundColor: "#FFFFFF",
  },
  passwordWrap: {
    position: "relative",
  },
  passwordInput: {
    paddingRight: 44,
  },
  eyeBtn: {
    position: "absolute",
    right: 0,
    top: 0,
    height: 52,
    width: 44,
    alignItems: "center",
    justifyContent: "center",
  },

  errorText: {
    marginTop: 12,
    fontSize: 13,
    fontWeight: "500",
    color: "#DC2626",
    textAlign: "center",
  },

  primaryButton: {
    marginTop: 16,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    height: 54,
    borderRadius: 14,
    backgroundColor: BRAND_ORANGE,
    gap: 8,
  },
  primaryButtonPressed: { opacity: 0.9 },
  primaryButtonDisabled: { opacity: 0.55 },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: "700",
    color: "#FFFFFF",
  },

  altLink: {
    alignItems: "center",
    paddingTop: 16,
    paddingBottom: 2,
  },
  altLinkText: {
    fontSize: 14,
    fontWeight: "600",
    color: BRAND_ORANGE,
  },
  altLinkMuted: {
    fontSize: 13,
    fontWeight: "500",
    color: MUTED_TEXT,
  },

  spacer: { flexGrow: 1, minHeight: 24 },

  footer: {
    alignItems: "center",
    gap: 14,
    paddingTop: 8,
  },
  guestLink: {
    paddingVertical: 8,
    paddingHorizontal: 12,
  },
  guestLinkText: {
    fontSize: 14,
    fontWeight: "600",
    color: DARK_TEXT,
    textDecorationLine: "underline",
    textDecorationColor: BORDER,
  },
  legalText: {
    fontSize: 11,
    fontWeight: "400",
    color: MUTED_TEXT,
    textAlign: "center",
    lineHeight: 16,
    paddingHorizontal: 8,
  },
  legalLink: {
    color: BRAND_ORANGE,
    fontWeight: "600",
  },
});
