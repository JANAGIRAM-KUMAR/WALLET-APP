// styles/create.styles.js
import { StyleSheet } from "react-native";
import { COLORS as DEFAULT_COLORS } from "../../constants/colors";

export const createCreateStyles = (COLORS = DEFAULT_COLORS) =>
  StyleSheet.create({
    container: {
      flex: 1,
      backgroundColor: COLORS.background,
    },
    header: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      padding: 20,
      borderBottomWidth: 1,
      borderBottomColor: COLORS.border,
    },
    headerTitle: {
      fontSize: 18,
      fontWeight: "600",
      color: COLORS.text,
    },
    backButton: {
      padding: 5,
    },
    saveButtonContainer: {
      flexDirection: "row",
      alignItems: "center",
      gap: 4,
    },
    saveButtonDisabled: {
      opacity: 0.5,
    },
    saveButton: {
      fontSize: 16,
      color: COLORS.primary,
      fontWeight: "600",
    },
    card: {
      backgroundColor: COLORS.card,
      margin: 16,
      borderRadius: 16,
      padding: 16,
      borderWidth: 1,
      borderColor: COLORS.border,
      shadowColor: COLORS.shadow,
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.12,
      shadowRadius: 6,
      elevation: 3,
    },
    typeSelector: {
      flexDirection: "row",
      marginBottom: 20,
      gap: 10,
    },
    typeButton: {
      flex: 1,
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      paddingVertical: 12,
      borderRadius: 25,
      borderWidth: 1,
      borderColor: COLORS.border,
      backgroundColor: COLORS.surface || COLORS.white,
    },
    typeButtonActive: {
      backgroundColor: COLORS.primary,
      borderColor: COLORS.primary,
    },
    typeIcon: {
      marginRight: 8,
    },
    typeButtonText: {
      color: COLORS.text,
      fontSize: 16,
      fontWeight: "500",
    },
    typeButtonTextActive: {
      color: COLORS.white,
    },
    amountContainer: {
      flexDirection: "row",
      alignItems: "center",
      borderBottomWidth: 1,
      borderBottomColor: COLORS.border,
      paddingBottom: 16,
      marginBottom: 20,
    },
    currencySymbol: {
      fontSize: 32,
      fontWeight: "bold",
      color: COLORS.text,
      marginRight: 8,
    },
    amountInput: {
      flex: 1,
      fontSize: 36,
      fontWeight: "bold",
      color: COLORS.text,
    },
    inputContainer: {
      flexDirection: "row",
      alignItems: "center",
      borderWidth: 1,
      borderColor: COLORS.border,
      borderRadius: 12,
      padding: 4,
      marginBottom: 20,
      backgroundColor: COLORS.surface || COLORS.white,
    },
    inputIcon: {
      marginHorizontal: 12,
    },
    input: {
      flex: 1,
      padding: 12,
      fontSize: 16,
      color: COLORS.text,
    },
    sectionTitleContainer: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
      marginBottom: 15,
      marginTop: 10,
    },
    sectionTitle: {
      fontSize: 18,
      fontWeight: "600",
      color: COLORS.text,
    },
    categoryGrid: {
      flexDirection: "row",
      flexWrap: "wrap",
      gap: 10,
    },
    categoryButton: {
      flexDirection: "row",
      alignItems: "center",
      paddingHorizontal: 16,
      paddingVertical: 10,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: COLORS.border,
      backgroundColor: COLORS.surface || COLORS.white,
    },
    categoryButtonActive: {
      backgroundColor: COLORS.primary,
      borderColor: COLORS.primary,
    },
    categoryIcon: {
      marginRight: 6,
    },
    categoryButtonText: {
      color: COLORS.text,
      fontSize: 14,
    },
    categoryButtonTextActive: {
      color: COLORS.white,
    },
    loadingContainer: {
      padding: 20,
      alignItems: "center",
      justifyContent: "center",
    },
    deleteTransactionButton: {
      flexDirection: "row",
      alignItems: "center",
      justifyContent: "center",
      gap: 8,
      marginHorizontal: 16,
      marginTop: 4,
      paddingVertical: 14,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: COLORS.expense,
      backgroundColor: COLORS.dangerBg || "#FFF5F5",
    },
    deleteTransactionButtonText: {
      color: COLORS.expense,
      fontSize: 16,
      fontWeight: "600",
    },
    dateSection: {
      marginBottom: 20,
    },
    dateHeaderRow: {
      flexDirection: "row",
      justifyContent: "space-between",
      alignItems: "center",
      marginBottom: 8,
    },
    dateLabelRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 6,
    },
    dateLabel: {
      fontSize: 14,
      fontWeight: "600",
      color: COLORS.text,
    },
    datePreviewText: {
      fontSize: 13,
      fontWeight: "600",
      color: COLORS.primary,
    },
    dateQuickRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
    },
    datePresetChip: {
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: COLORS.border,
      backgroundColor: COLORS.surface || COLORS.white,
    },
    datePresetChipActive: {
      backgroundColor: COLORS.primary,
      borderColor: COLORS.primary,
    },
    datePresetChipText: {
      fontSize: 13,
      fontWeight: "600",
      color: COLORS.text,
    },
    datePresetChipTextActive: {
      color: COLORS.white,
    },
    datePickerRow: {
      flexDirection: "row",
      alignItems: "center",
      gap: 8,
      marginTop: 8,
    },
    dateStepButton: {
      width: 40,
      height: 44,
      borderRadius: 12,
      borderWidth: 1,
      borderColor: COLORS.border,
      backgroundColor: COLORS.surface || COLORS.white,
      alignItems: "center",
      justifyContent: "center",
    },
    dateInputBox: {
      flex: 1,
      height: 44,
      flexDirection: "row",
      alignItems: "center",
      borderWidth: 1,
      borderColor: COLORS.border,
      borderRadius: 12,
      paddingHorizontal: 12,
      backgroundColor: COLORS.surface || COLORS.white,
      gap: 8,
    },
    dateTextInput: {
      flex: 1,
      fontSize: 15,
      fontWeight: "500",
      color: COLORS.text,
      fontVariant: ["tabular-nums"],
    },
  });

export const styles = createCreateStyles(DEFAULT_COLORS);
