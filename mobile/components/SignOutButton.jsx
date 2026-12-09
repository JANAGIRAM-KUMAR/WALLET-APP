import { useState } from "react";
import { useClerk } from "@clerk/clerk-expo";
import { ActivityIndicator, TouchableOpacity } from "react-native";
import { styles } from "../assets/styles/home.styles";
import { Ionicons } from "@expo/vector-icons";
import { COLORS } from "../constants/colors";
import { confirmAction, showAlert, triggerHaptic } from "../lib/utils";

export const SignOutButton = () => {
  const { signOut } = useClerk();
  const [isSigningOut, setIsSigningOut] = useState(false);

  const performSignOut = async () => {
    if (isSigningOut) return;
    setIsSigningOut(true);
    triggerHaptic("light");
    try {
      await signOut();
    } catch (error) {
      triggerHaptic("error");
      showAlert("Error", error?.message || "Failed to log out. Please try again.");
      setIsSigningOut(false);
    }
  };

  const handleSignOut = () => {
    if (isSigningOut) return;
    confirmAction("Log Out", "Are you sure you want to log out?", "Log Out", performSignOut);
  };

  return (
    <TouchableOpacity
      style={styles.logoutButton}
      onPress={handleSignOut}
      disabled={isSigningOut}
      accessibilityLabel="Log out"
    >
      {isSigningOut ? (
        <ActivityIndicator size="small" color={COLORS.text} />
      ) : (
        <Ionicons name="log-out-outline" size={22} color={COLORS.text} />
      )}
    </TouchableOpacity>
  );
};