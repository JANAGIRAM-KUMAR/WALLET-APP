import { Alert, Platform } from "react-native";
import * as Haptics from "expo-haptics";

/**
 * Trigger light haptic feedback on native devices without failing on web or unsupported hardware.
 */
export function triggerHaptic(kind = "light") {
  if (Platform.OS === "web") return;
  try {
    if (kind === "success") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    } else if (kind === "error") {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
    } else {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  } catch {
    // Ignore haptic errors on devices/simulators without haptic support
  }
}

/**
 * Validate basic email format before sending network auth requests.
 */
export function isValidEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Format an ISO or SQL date string into a readable date.
 */
export function formatDate(dateString) {
  if (!dateString) return "";
  const str = String(dateString).trim();
  const dateOnlyMatch = /^(\d{4})-(\d{2})-(\d{2})(?:T.*)?$/.exec(str);
  const date = dateOnlyMatch
    ? new Date(Number(dateOnlyMatch[1]), Number(dateOnlyMatch[2]) - 1, Number(dateOnlyMatch[3]))
    : new Date(str);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-IN", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

/**
 * Parse a numeric value safely, returning 0 for non-finite inputs.
 */
export function parseSafeAmount(value) {
  const num = typeof value === "number" ? value : parseFloat(value);
  return Number.isFinite(num) ? num : 0;
}

/**
 * Format a numeric value as Indian Rupees (INR) with en-IN grouping (e.g. ₹1,25,000.00).
 */
export function formatINR(value, { showSign = false } = {}) {
  const num = parseSafeAmount(value);
  const abs = Math.abs(num);
  let formatted;
  try {
    formatted = abs.toLocaleString("en-IN", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
  } catch {
    formatted = abs.toFixed(2);
  }
  if (num < 0) return `-₹${formatted}`;
  if (showSign && num > 0) return `+₹${formatted}`;
  return `₹${formatted}`;
}

/**
 * Display a cross-platform alert dialog (native Alert on iOS/Android, window.alert on web).
 */
export function showAlert(title, message) {
  if (Platform.OS === "web") {
    if (typeof window !== "undefined") {
      window.alert(message ? `${title}\n\n${message}` : title);
    }
    return;
  }
  Alert.alert(title, message);
}

/**
 * Prompt the user for confirmation across native and web platforms.
 */
export function confirmAction(title, message, confirmLabel, onConfirm) {
  if (Platform.OS === "web") {
    if (typeof window !== "undefined" && window.confirm(`${title}\n\n${message}`)) {
      onConfirm();
    }
    return;
  }
  Alert.alert(title, message, [
    { text: "Cancel", style: "cancel" },
    { text: confirmLabel, style: "destructive", onPress: onConfirm },
  ]);
}

const DEFAULT_CLERK_MESSAGES = {
  form_identifier_not_found: "No account found with that email address.",
  form_password_incorrect: "Incorrect password. Please try again.",
  form_identifier_exists: "Email already in use. Please try signing in.",
  form_password_length_too_short: "Password must be at least 8 characters long.",
  form_password_pwned: "Please choose a stronger, less common password.",
  form_username_invalid_length: "Username must be between 3 and 64 characters.",
  form_username_invalid_character: "Username can only contain letters, numbers, '-' and '_'.",
  form_code_incorrect: "Incorrect verification code. Please check and try again.",
  verification_expired: "Verification code expired. Please request a new code.",
  verification_failed: "Too many incorrect attempts. Please request a new code.",
  too_many_requests: "Too many attempts. Please wait a moment and try again.",
};

/**
 * Extract a user-friendly error message from Clerk errors with optional code overrides.
 */
export function getClerkErrorMessage(err, codeMessages = {}) {
  const firstError = err?.errors?.[0];
  const code = firstError?.code;
  const paramName = firstError?.meta?.paramName;
  if (code === "form_identifier_exists" && paramName === "username") {
    return "That username is already taken. Please choose another.";
  }
  if (code && codeMessages[code]) {
    return codeMessages[code];
  }
  if (code && DEFAULT_CLERK_MESSAGES[code]) {
    return DEFAULT_CLERK_MESSAGES[code];
  }
  return (
    firstError?.longMessage ||
    firstError?.message ||
    err?.message ||
    "Something went wrong. Please try again."
  );
}