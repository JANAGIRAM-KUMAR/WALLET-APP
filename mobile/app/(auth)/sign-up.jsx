import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { useSignUp } from "@clerk/clerk-expo";
import { Link, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { styles } from "../../assets/styles/auth.styles";
import { COLORS } from "@/constants/colors.js";
import { Image } from "expo-image";
import { ErrorBanner } from "@/components/ErrorBanner";
import { AuthButton, AuthInput, OtpCodeInput } from "@/components/AuthPrimitives";
import { getClerkErrorMessage, isValidEmail, triggerHaptic } from "@/lib/utils";

const RESEND_COOLDOWN_SECONDS = 30;
const MIN_PASSWORD_LENGTH = 8;

export default function SignUpScreen() {
  const { isLoaded, signUp, setActive } = useSignUp();
  const router = useRouter();
  const passwordRef = useRef(null);

  const [emailAddress, setEmailAddress] = useState("");
  const [password, setPassword] = useState("");
  const [pendingVerification, setPendingVerification] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [infoMessage, setInfoMessage] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isResending, setIsResending] = useState(false);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    if (resendCooldown <= 0) return undefined;
    const timer = setTimeout(() => setResendCooldown((prev) => prev - 1), 1000);
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const handleEmailChange = (value) => {
    setEmailAddress(value);
    if (error || fieldError === "email") {
      setError("");
      setFieldError("");
    }
  };

  const handlePasswordChange = (value) => {
    setPassword(value);
    if (error || fieldError === "password") {
      setError("");
      setFieldError("");
    }
  };

  const onSignUpPress = async () => {
    if (!isLoaded || isSubmitting) return;

    const trimmedEmail = emailAddress.trim();
    if (!trimmedEmail) {
      setFieldError("email");
      setError("Please enter your email address.");
      triggerHaptic("error");
      return;
    }
    if (!isValidEmail(trimmedEmail)) {
      setFieldError("email");
      setError("Please enter a valid email address.");
      triggerHaptic("error");
      return;
    }
    if (password.length < MIN_PASSWORD_LENGTH) {
      setFieldError("password");
      setError(`Password must be at least ${MIN_PASSWORD_LENGTH} characters long.`);
      triggerHaptic("error");
      return;
    }

    setError("");
    setInfoMessage("");
    setFieldError("");
    setIsSubmitting(true);
    triggerHaptic("light");

    try {
      await signUp.create({
        emailAddress: trimmedEmail,
        password,
      });

      await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
      triggerHaptic("success");
      setCode("");
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setPendingVerification(true);
    } catch (err) {
      setError(getClerkErrorMessage(err));
      triggerHaptic("error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const verifyCode = async (otpValue = code) => {
    if (!isLoaded || isSubmitting) return;

    const cleanedCode = otpValue.replace(/\D/g, "");
    if (cleanedCode.length < 6) {
      setError("Please enter the full 6-digit verification code.");
      triggerHaptic("error");
      return;
    }

    setError("");
    setInfoMessage("");
    setIsSubmitting(true);
    triggerHaptic("light");

    try {
      const signUpAttempt = await signUp.attemptEmailAddressVerification({
        code: cleanedCode,
      });

      if (signUpAttempt.status === "complete") {
        await setActive({ session: signUpAttempt.createdSessionId });
        triggerHaptic("success");
        router.replace("/");
      } else {
        setError("Verification could not be completed. Please try again.");
        triggerHaptic("error");
      }
    } catch (err) {
      setError(getClerkErrorMessage(err));
      triggerHaptic("error");
    } finally {
      setIsSubmitting(false);
    }
  };

  const onResendPress = async () => {
    if (!isLoaded || isSubmitting || isResending || resendCooldown > 0) return;

    setError("");
    setInfoMessage("");
    setIsResending(true);
    triggerHaptic("light");

    try {
      await signUp.prepareEmailAddressVerification({ strategy: "email_code" });
      setResendCooldown(RESEND_COOLDOWN_SECONDS);
      setInfoMessage("A new verification code has been sent to your email.");
      triggerHaptic("success");
    } catch (err) {
      setError(getClerkErrorMessage(err));
      triggerHaptic("error");
    } finally {
      setIsResending(false);
    }
  };

  const onResetVerification = () => {
    if (isSubmitting || isResending) return;
    setPendingVerification(false);
    setCode("");
    setError("");
    setInfoMessage("");
    setResendCooldown(0);
  };

  if (pendingVerification) {
    return (
      <KeyboardAvoidingView
        style={{ flex: 1, backgroundColor: COLORS.background }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={{ flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.verificationContainer}>
            <View style={styles.verificationBadge}>
              <Ionicons name="mail-open-outline" size={32} color={COLORS.primary} />
            </View>
            <Text style={styles.verificationTitle}>Verify your email</Text>
            <Text style={styles.verificationSubtitle}>
              We sent a 6-digit verification code to{"\n"}
              <Text style={styles.verificationEmailHighlight}>{emailAddress.trim()}</Text>
            </Text>

            <ErrorBanner message={error} onDismiss={() => setError("")} />
            <ErrorBanner
              message={infoMessage}
              variant="success"
              onDismiss={() => setInfoMessage("")}
            />

            <OtpCodeInput
              value={code}
              onChangeText={(nextCode) => {
                setCode(nextCode);
                if (error) setError("");
              }}
              onComplete={(completedCode) => verifyCode(completedCode)}
              hasError={Boolean(error)}
              editable={!isSubmitting}
            />

            <AuthButton
              title="Verify Email"
              loadingTitle="Verifying code..."
              loading={isSubmitting}
              disabled={!isLoaded || code.length < 6}
              onPress={() => verifyCode()}
              style={{ width: "100%" }}
            />

            <View style={styles.resendRow}>
              <Text style={styles.footerText}>Didn&apos;t receive the code?</Text>
              {isResending ? (
                <ActivityIndicator size="small" color={COLORS.primary} />
              ) : resendCooldown > 0 ? (
                <Text style={styles.secondaryActionText}>Resend in {resendCooldown}s</Text>
              ) : (
                <TouchableOpacity onPress={onResendPress} disabled={isSubmitting}>
                  <Text style={styles.linkText}>Resend code</Text>
                </TouchableOpacity>
              )}
            </View>

            <TouchableOpacity
              style={styles.secondaryActionButton}
              onPress={onResetVerification}
              disabled={isSubmitting || isResending}
            >
              <Ionicons name="arrow-back" size={16} color={COLORS.textLight} />
              <Text style={styles.secondaryActionText}>Use a different email</Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    );
  }

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: COLORS.background }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.container}>
          <Image
            source={require("../../assets/images/revenue-i2.png")}
            style={styles.illustration}
            contentFit="contain"
          />
          <Text style={styles.title}>Create Account</Text>
          <Text style={styles.subtitle}>Sign up to start tracking your income and expenses</Text>

          <ErrorBanner message={error} onDismiss={() => setError("")} />

          <AuthInput
            iconName="mail-outline"
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            textContentType="emailAddress"
            autoComplete="email"
            returnKeyType="next"
            editable={!isSubmitting}
            hasError={fieldError === "email"}
            value={emailAddress}
            placeholder="Enter email"
            onChangeText={handleEmailChange}
            onSubmitEditing={() => passwordRef.current?.focus()}
          />

          <AuthInput
            ref={passwordRef}
            iconName="lock-closed-outline"
            isPassword
            textContentType="newPassword"
            autoComplete="password-new"
            returnKeyType="go"
            editable={!isSubmitting}
            hasError={fieldError === "password"}
            value={password}
            placeholder="Create password"
            onChangeText={handlePasswordChange}
            onSubmitEditing={onSignUpPress}
          />
          <Text style={styles.helperHint}>Must be at least {MIN_PASSWORD_LENGTH} characters</Text>

          <AuthButton
            title="Create Account"
            loadingTitle="Sending verification code..."
            loading={isSubmitting}
            disabled={!isLoaded}
            onPress={onSignUpPress}
          />

          <View style={styles.footerContainer}>
            <Text style={styles.footerText}>Already have an account?</Text>
            <Link href="/sign-in" asChild>
              <TouchableOpacity disabled={isSubmitting}>
                <Text style={styles.linkText}>Sign in</Text>
              </TouchableOpacity>
            </Link>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}