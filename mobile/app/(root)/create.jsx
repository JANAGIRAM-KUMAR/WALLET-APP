import {
  View,
  Text,
  TouchableOpacity,
  TextInput,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
} from "react-native";
import { useLocalSearchParams, useRouter } from "expo-router";
import { useUser } from "@clerk/clerk-expo";
import { useMemo, useState } from "react";
import { createCreateStyles } from "../../assets/styles/create.styles";
import { useTheme } from "../../context/ThemeContext";
import { Ionicons } from "@expo/vector-icons";
import { useTransactions } from "../../hooks/useTransactions";
import { confirmAction, formatDate, showAlert, triggerHaptic } from "../../lib/utils";
import { extractTransactionDate, isValidIsoDate, toIsoDateString } from "../../lib/statement";

const CATEGORIES = [
  { id: "food", name: "Food & Drinks", icon: "fast-food" },
  { id: "shopping", name: "Shopping", icon: "cart" },
  { id: "transportation", name: "Transportation", icon: "car" },
  { id: "entertainment", name: "Entertainment", icon: "film" },
  { id: "bills", name: "Bills", icon: "receipt" },
  { id: "income", name: "Income", icon: "cash" },
  { id: "other", name: "Other", icon: "ellipsis-horizontal" },
];

const CreateScreen = () => {
  const router = useRouter();
  const { user } = useUser();
  const params = useLocalSearchParams();
  const { colors } = useTheme();
  const styles = useMemo(() => createCreateStyles(colors), [colors]);
  const { createTransaction, updateTransaction, deleteTransaction } = useTransactions();

  const editId = params?.id ? String(params.id) : null;
  const isEditMode = Boolean(editId);
  const initialNumericAmount = params?.amount ? parseFloat(String(params.amount)) : NaN;
  const hasValidInitialAmount = Number.isFinite(initialNumericAmount) && initialNumericAmount !== 0;

  const todayStr = useMemo(() => toIsoDateString(new Date()), []);
  const yesterdayStr = useMemo(() => {
    const dt = new Date();
    dt.setDate(dt.getDate() - 1);
    return toIsoDateString(dt);
  }, []);
  const initialDate = params?.created_at
    ? extractTransactionDate(String(params.created_at)) || todayStr
    : todayStr;

  const [title, setTitle] = useState(params?.title ? String(params.title) : "");
  const [amount, setAmount] = useState(
    hasValidInitialAmount ? String(Math.abs(initialNumericAmount)) : ""
  );
  const [selectedCategory, setSelectedCategory] = useState(
    params?.category ? String(params.category) : "Food & Drinks"
  );
  const [isExpense, setIsExpense] = useState(
    hasValidInitialAmount ? initialNumericAmount < 0 : true
  );
  const [transactionDate, setTransactionDate] = useState(initialDate);

  const navigateBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace("/");
    }
  };

  const handleAmountChange = (raw) => {
    const sanitized = raw.replace(/[^0-9.]/g, "");
    const parts = sanitized.split(".");
    if (parts.length > 2) return;
    if (parts[1] && parts[1].length > 2) return;
    setAmount(sanitized);
  };

  const handleTypeSelect = (expenseSelected) => {
    setIsExpense(expenseSelected);
    triggerHaptic("light");
    if (!expenseSelected && selectedCategory === "Food & Drinks") {
      setSelectedCategory("Income");
    } else if (expenseSelected && selectedCategory === "Income") {
      setSelectedCategory("Food & Drinks");
    }
  };

  const shiftTransactionDate = (deltaDays) => {
    triggerHaptic("light");
    const base = isValidIsoDate(transactionDate) ? transactionDate : todayStr;
    const [y, m, d] = base.split("-").map(Number);
    const shifted = new Date(y, m - 1, d + deltaDays);
    setTransactionDate(toIsoDateString(shifted));
  };

  const handleSave = () => {
    if (!user?.id) {
      triggerHaptic("error");
      showAlert("Error", "You must be signed in to save a transaction");
      return;
    }
    if (!title.trim()) {
      triggerHaptic("error");
      showAlert("Error", "Please enter a transaction title");
      return;
    }
    const parsedAmount = parseFloat(amount);
    if (!amount || Number.isNaN(parsedAmount) || parsedAmount <= 0) {
      triggerHaptic("error");
      showAlert("Error", "Please enter a valid amount");
      return;
    }
    if (parsedAmount > 99_999_999.99) {
      triggerHaptic("error");
      showAlert("Error", "Amount cannot exceed ₹9,99,99,999.99");
      return;
    }
    if (!selectedCategory) {
      triggerHaptic("error");
      showAlert("Error", "Please select a category");
      return;
    }
    const trimmedDate = transactionDate.trim();
    if (!isValidIsoDate(trimmedDate)) {
      triggerHaptic("error");
      showAlert("Error", "Please enter a valid date as YYYY-MM-DD");
      return;
    }

    const formattedAmount = isExpense ? -Math.abs(parsedAmount) : Math.abs(parsedAmount);
    if (isEditMode) {
      updateTransaction({
        id: /^\d+$/.test(editId) ? Number(editId) : editId,
        title: title.trim(),
        amount: formattedAmount,
        category: selectedCategory,
        created_at: trimmedDate,
      });
    } else {
      createTransaction({
        title: title.trim(),
        amount: formattedAmount,
        category: selectedCategory,
        created_at: trimmedDate,
      });
    }
    triggerHaptic("success");
    navigateBack();
  };

  const handleDelete = () => {
    if (!isEditMode) return;
    const targetId = /^\d+$/.test(editId) ? Number(editId) : editId;
    confirmAction(
      "Delete Transaction",
      "Are you sure you want to delete this transaction?",
      "Delete",
      () => {
        deleteTransaction(targetId);
        navigateBack();
      }
    );
  };

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === "ios" ? "padding" : "height"}
    >
      {/* HEADER */}
      <View style={styles.header}>
        <TouchableOpacity style={styles.backButton} onPress={navigateBack}>
          <Ionicons name="arrow-back" size={24} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>
          {isEditMode ? "Edit Transaction" : "New Transaction"}
        </Text>
        <TouchableOpacity style={styles.saveButtonContainer} onPress={handleSave}>
          <Text style={styles.saveButton}>{isEditMode ? "Update" : "Save"}</Text>
          <Ionicons name="checkmark" size={18} color={colors.primary} />
        </TouchableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={{ paddingBottom: 24 }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.card}>
          <View style={styles.typeSelector}>
            {/* EXPENSE SELECTOR */}
            <TouchableOpacity
              style={[styles.typeButton, isExpense && styles.typeButtonActive]}
              onPress={() => handleTypeSelect(true)}
            >
              <Ionicons
                name="arrow-up-circle"
                size={22}
                color={isExpense ? colors.white : colors.expense}
                style={styles.typeIcon}
              />
              <Text style={[styles.typeButtonText, isExpense && styles.typeButtonTextActive]}>
                Expense
              </Text>
            </TouchableOpacity>

            {/* INCOME SELECTOR */}
            <TouchableOpacity
              style={[styles.typeButton, !isExpense && styles.typeButtonActive]}
              onPress={() => handleTypeSelect(false)}
            >
              <Ionicons
                name="arrow-down-circle"
                size={22}
                color={!isExpense ? colors.white : colors.income}
                style={styles.typeIcon}
              />
              <Text style={[styles.typeButtonText, !isExpense && styles.typeButtonTextActive]}>
                Income
              </Text>
            </TouchableOpacity>
          </View>

          {/* AMOUNT CONTAINER */}
          <View style={styles.amountContainer}>
            <Text style={styles.currencySymbol}>₹</Text>
            <TextInput
              style={styles.amountInput}
              placeholder="0.00"
              placeholderTextColor={colors.textLight}
              value={amount}
              onChangeText={handleAmountChange}
              keyboardType="decimal-pad"
              autoFocus={!isEditMode}
            />
          </View>

          {/* INPUT CONTAINER */}
          <View style={styles.inputContainer}>
            <Ionicons
              name="create-outline"
              size={22}
              color={colors.textLight}
              style={styles.inputIcon}
            />
            <TextInput
              style={styles.input}
              placeholder="Transaction Title"
              placeholderTextColor={colors.textLight}
              value={title}
              onChangeText={setTitle}
              maxLength={100}
              returnKeyType="done"
              onSubmitEditing={handleSave}
            />
          </View>

          {/* DATE SELECTOR */}
          <View style={styles.dateSection}>
            <View style={styles.dateHeaderRow}>
              <View style={styles.dateLabelRow}>
                <Ionicons name="calendar-outline" size={16} color={colors.text} />
                <Text style={styles.dateLabel}>Date</Text>
              </View>
              <Text
                style={[
                  styles.datePreviewText,
                  !isValidIsoDate(transactionDate) && { color: colors.expense },
                ]}
              >
                {isValidIsoDate(transactionDate)
                  ? formatDate(`${transactionDate}T00:00:00`)
                  : "Use YYYY-MM-DD"}
              </Text>
            </View>

            <View style={styles.dateQuickRow}>
              <TouchableOpacity
                style={[
                  styles.datePresetChip,
                  transactionDate === todayStr && styles.datePresetChipActive,
                ]}
                onPress={() => {
                  triggerHaptic("light");
                  setTransactionDate(todayStr);
                }}
              >
                <Text
                  style={[
                    styles.datePresetChipText,
                    transactionDate === todayStr && styles.datePresetChipTextActive,
                  ]}
                >
                  Today
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.datePresetChip,
                  transactionDate === yesterdayStr && styles.datePresetChipActive,
                ]}
                onPress={() => {
                  triggerHaptic("light");
                  setTransactionDate(yesterdayStr);
                }}
              >
                <Text
                  style={[
                    styles.datePresetChipText,
                    transactionDate === yesterdayStr && styles.datePresetChipTextActive,
                  ]}
                >
                  Yesterday
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.datePickerRow}>
              <TouchableOpacity
                style={styles.dateStepButton}
                onPress={() => shiftTransactionDate(-1)}
                accessibilityLabel="Previous day"
              >
                <Ionicons name="chevron-back" size={18} color={colors.text} />
              </TouchableOpacity>

              <View style={styles.dateInputBox}>
                <TextInput
                  style={styles.dateTextInput}
                  value={transactionDate}
                  onChangeText={setTransactionDate}
                  placeholder="YYYY-MM-DD"
                  placeholderTextColor={colors.textLight}
                  autoCapitalize="none"
                  autoCorrect={false}
                  maxLength={10}
                />
              </View>

              <TouchableOpacity
                style={styles.dateStepButton}
                onPress={() => shiftTransactionDate(1)}
                accessibilityLabel="Next day"
              >
                <Ionicons name="chevron-forward" size={18} color={colors.text} />
              </TouchableOpacity>
            </View>
          </View>

          {/* CATEGORY */}
          <View style={styles.sectionTitleContainer}>
            <Ionicons name="pricetag-outline" size={16} color={colors.text} />
            <Text style={styles.sectionTitle}>Category</Text>
          </View>

          <View style={styles.categoryGrid}>
            {CATEGORIES.map((category) => (
              <TouchableOpacity
                key={category.id}
                style={[
                  styles.categoryButton,
                  selectedCategory === category.name && styles.categoryButtonActive,
                ]}
                onPress={() => {
                  setSelectedCategory(category.name);
                  triggerHaptic("light");
                }}
              >
                <Ionicons
                  name={category.icon}
                  size={20}
                  color={selectedCategory === category.name ? colors.white : colors.text}
                  style={styles.categoryIcon}
                />
                <Text
                  style={[
                    styles.categoryButtonText,
                    selectedCategory === category.name && styles.categoryButtonTextActive,
                  ]}
                >
                  {category.name}
                </Text>
              </TouchableOpacity>
            ))}
          </View>
        </View>

        {isEditMode ? (
          <TouchableOpacity style={styles.deleteTransactionButton} onPress={handleDelete}>
            <Ionicons name="trash-outline" size={18} color={colors.expense} />
            <Text style={styles.deleteTransactionButtonText}>Delete Transaction</Text>
          </TouchableOpacity>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
};
export default CreateScreen;