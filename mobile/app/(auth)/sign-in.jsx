import { useSignIn } from "@clerk/clerk-expo";
import { Link, useRouter } from "expo-router";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { Image } from "expo-image";
import React, { useMemo, useRef, useState } from "react";
import { createAuthStyles } from "../../assets/styles/auth.styles";
import { useTheme } from "@/context/ThemeContext";
import { ErrorBanner } from "@/components/ErrorBanner";
import { AuthButton, AuthInput } from "@/components/AuthPrimitives";
import { getClerkErrorMessage, isValidEmail, triggerHaptic } from "@/lib/utils";

export default function Page() {
  const { signIn, setActive, isLoaded } = useSignIn();
  const router = useRouter();
  const { colors } = useTheme();
  const styles = useMemo(() => createAuthStyles(colors), [colors]);
  const passwordRef = useRef(null);

  const [emailAddress, setEmailAddress] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [fieldError, setFieldError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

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

  const onSignInPress = async () => {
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
    if (!password) {
      setFieldError("password");
      setError("Please enter your password.");
      triggerHaptic("error");
      return;
    }

    setError("");
    setFieldError("");
    setIsSubmitting(true);
    triggerHaptic("light");

    try {
      const signInAttempt = await signIn.create({
        identifier: trimmedEmail,
        password,
      });

      if (signInAttempt.status === "complete") {
        await setActive({ session: signInAttempt.createdSessionId });
        triggerHaptic("success");
        router.replace("/");
      } else {
        setError("Additional verification is required to complete sign-in.");
        triggerHaptic("error");
      }
    } catch (err) {
      setError(getClerkErrorMessage(err));
      triggerHaptic("error");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={{ flex: 1, backgroundColor: colors.background }}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      <ScrollView
        contentContainerStyle={{ flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.container}>
          <Image
            source={require("../../assets/images/revenue-i4.png")}
            style={styles.illustration}
            contentFit="contain"
          />
          <Text style={styles.title}>Welcome Back</Text>
          <Text style={styles.subtitle}>Sign in to manage your transactions and balance</Text>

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
            hasError={fieldError === "email" || Boolean(error && !fieldError)}
            value={emailAddress}
            placeholder="Enter email"
            onChangeText={handleEmailChange}
            onSubmitEditing={() => passwordRef.current?.focus()}
          />

          <AuthInput
            ref={passwordRef}
            iconName="lock-closed-outline"
            isPassword
            textContentType="password"
            autoComplete="password"
            returnKeyType="go"
            editable={!isSubmitting}
            hasError={fieldError === "password" || Boolean(error && !fieldError)}
            value={password}
            placeholder="Enter password"
            onChangeText={handlePasswordChange}
            onSubmitEditing={onSignInPress}
          />

          <AuthButton
            title="Sign In"
            loadingTitle="Signing in..."
            loading={isSubmitting}
            disabled={!isLoaded}
            onPress={onSignInPress}
          />

          <View style={styles.footerContainer}>
            <Text style={styles.footerText}>Don&apos;t have an account?</Text>
            <Link href="/sign-up" asChild>
              <TouchableOpacity disabled={isSubmitting}>
                <Text style={styles.linkText}>Sign up</Text>
              </TouchableOpacity>
            </Link>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}