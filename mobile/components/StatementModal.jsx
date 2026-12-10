import { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { createHomeStyles } from "../assets/styles/home.styles";
import { useTheme } from "../context/ThemeContext";
import { formatINR, showAlert, triggerHaptic } from "../lib/utils";
import {
  exportStatementCsv,
  exportStatementPdf,
  fetchStatementForPeriod,
  filterTransactionsForPeriod,
  formatPeriodLabel,
  getMonthPeriod,
  getPresetPeriod,
  getSelectableMonths,
  isValidIsoDate,
} from "../lib/statement";

const PRESETS = [
  { key: "this_month", label: "This Month" },
  { key: "last_month", label: "Last Month" },
  { key: "last_30_days", label: "Last 30 Days" },
  { key: "all_time", label: "All Time" },
];

/**
 * Interactive modal for selecting a monthly or custom date period and downloading a PDF/CSV INR statement.
 */
export const StatementModal = ({
  visible,
  onClose,
  userId,
  getToken,
  accountLabel = "",
  transactions = [],
}) => {
  const { colors } = useTheme();
  const styles = useMemo(() => createHomeStyles(colors), [colors]);

  const defaultPreset = useMemo(() => getPresetPeriod("this_month"), []);
  const [selectedKey, setSelectedKey] = useState(defaultPreset.key);
  const [fromDate, setFromDate] = useState(defaultPreset.from || "");
  const [toDate, setToDate] = useState(defaultPreset.to || "");
  const [exportingFormat, setExportingFormat] = useState(null);

  const monthOptions = useMemo(() => getSelectableMonths(transactions), [transactions]);

  useEffect(() => {
    if (!visible) return;
    const fresh = getPresetPeriod("this_month");
    setSelectedKey(fresh.key);
    setFromDate(fresh.from || "");
    setToDate(fresh.to || "");
    setExportingFormat(null);
  }, [visible]);

  const trimmedFrom = fromDate.trim();
  const trimmedTo = toDate.trim();

  const validationError = useMemo(() => {
    if (trimmedFrom && !isValidIsoDate(trimmedFrom)) {
      return "Enter Start Date as YYYY-MM-DD (e.g. 2026-12-01).";
    }
    if (trimmedTo && !isValidIsoDate(trimmedTo)) {
      return "Enter End Date as YYYY-MM-DD (e.g. 2026-12-31).";
    }
    if (trimmedFrom && trimmedTo && trimmedFrom > trimmedTo) {
      return "Start Date cannot be later than End Date.";
    }
    return "";
  }, [trimmedFrom, trimmedTo]);

  const activePeriod = useMemo(
    () => ({
      from: !validationError && trimmedFrom ? trimmedFrom : null,
      to: !validationError && trimmedTo ? trimmedTo : null,
    }),
    [trimmedFrom, trimmedTo, validationError]
  );

  const preview = useMemo(
    () => filterTransactionsForPeriod(transactions, activePeriod),
    [transactions, activePeriod]
  );

  const handleSelectPreset = (presetKey) => {
    triggerHaptic("light");
    const period = getPresetPeriod(presetKey);
    setSelectedKey(period.key);
    setFromDate(period.from || "");
    setToDate(period.to || "");
  };

  const handleSelectMonth = (monthKey) => {
    triggerHaptic("light");
    const period = getMonthPeriod(monthKey);
    setSelectedKey(period.key);
    setFromDate(period.from);
    setToDate(period.to);
  };

  const handleExport = async (format) => {
    if (validationError || exportingFormat) return;
    setExportingFormat(format);
    triggerHaptic("light");

    try {
      const statementData = await fetchStatementForPeriod(userId, activePeriod, transactions, getToken);
      if (format === "pdf") {
        await exportStatementPdf({
          transactions: statementData.transactions,
          summary: statementData.summary,
          period: activePeriod,
          accountLabel,
        });
      } else {
        await exportStatementCsv({
          transactions: statementData.transactions,
          summary: statementData.summary,
          period: activePeriod,
        });
      }
      triggerHaptic("success");
      if (Platform.OS === "web" && format === "csv") {
        showAlert("Statement Downloaded", "Your INR statement CSV has been downloaded.");
      }
    } catch (error) {
      triggerHaptic("error");
      showAlert("Export Failed", error?.message || "Unable to generate statement right now.");
    } finally {
      setExportingFormat(null);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
      >
        <Pressable style={styles.modalBackdrop} onPress={onClose}>
          <Pressable style={styles.statementModalCard} onPress={() => {}}>
            <View style={styles.modalHeader}>
              <View>
                <Text style={styles.modalTitle}>Download Statement</Text>
                <Text style={styles.modalSubtitle}>Select a monthly or custom INR period</Text>
              </View>
              <TouchableOpacity onPress={onClose} hitSlop={8} accessibilityLabel="Close">
                <Ionicons name="close" size={22} color={colors.textLight} />
              </TouchableOpacity>
            </View>

            <ScrollView showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">
              <Text style={styles.modalSectionLabel}>Quick Period</Text>
              <View style={styles.chipWrap}>
                {PRESETS.map((preset) => {
                  const active = selectedKey === preset.key;
                  return (
                    <TouchableOpacity
                      key={preset.key}
                      style={[styles.periodChip, active && styles.periodChipActive]}
                      onPress={() => handleSelectPreset(preset.key)}
                    >
                      <Text style={[styles.periodChipText, active && styles.periodChipTextActive]}>
                        {preset.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <Text style={styles.modalSectionLabel}>Monthly</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.monthScrollRow}
              >
                {monthOptions.map((m) => {
                  const active = selectedKey === m.key;
                  return (
                    <TouchableOpacity
                      key={m.key}
                      style={[styles.periodChip, active && styles.periodChipActive]}
                      onPress={() => handleSelectMonth(m.monthKey)}
                    >
                      <Text style={[styles.periodChipText, active && styles.periodChipTextActive]}>
                        {m.shortLabel}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>

              <Text style={styles.modalSectionLabel}>Custom Date Range</Text>
              <View style={styles.dateRangeRow}>
                <View style={styles.dateInputCol}>
                  <Text style={styles.dateInputLabel}>From</Text>
                  <TextInput
                    style={styles.dateInput}
                    value={fromDate}
                    onChangeText={(text) => {
                      setSelectedKey("custom");
                      setFromDate(text);
                    }}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={colors.textLight}
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={10}
                  />
                </View>
                <View style={styles.dateInputCol}>
                  <Text style={styles.dateInputLabel}>To</Text>
                  <TextInput
                    style={styles.dateInput}
                    value={toDate}
                    onChangeText={(text) => {
                      setSelectedKey("custom");
                      setToDate(text);
                    }}
                    placeholder="YYYY-MM-DD"
                    placeholderTextColor={colors.textLight}
                    autoCapitalize="none"
                    autoCorrect={false}
                    maxLength={10}
                  />
                </View>
              </View>

              {validationError ? (
                <View style={styles.statementErrorBox}>
                  <Ionicons name="alert-circle-outline" size={16} color={colors.expense} />
                  <Text style={styles.statementErrorText}>{validationError}</Text>
                </View>
              ) : (
                <View style={styles.statementSummaryCard}>
                  <View style={styles.statementSummaryTop}>
                    <Text style={styles.statementPeriodText}>
                      {formatPeriodLabel(activePeriod)}
                    </Text>
                    <Text style={styles.statementCountBadge}>
                      {preview.summary.count} {preview.summary.count === 1 ? "item" : "items"}
                    </Text>
                  </View>
                  <View style={styles.statementStatsRow}>
                    <View style={styles.statementStatCol}>
                      <Text style={styles.statementStatLabel}>Income</Text>
                      <Text
                        style={[styles.statementStatVal, { color: colors.income }]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.7}
                      >
                        +{formatINR(preview.summary.income)}
                      </Text>
                    </View>
                    <View style={styles.statementStatCol}>
                      <Text style={styles.statementStatLabel}>Expenses</Text>
                      <Text
                        style={[styles.statementStatVal, { color: colors.expense }]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.7}
                      >
                        -{formatINR(Math.abs(preview.summary.expenses))}
                      </Text>
                    </View>
                    <View style={styles.statementStatCol}>
                      <Text style={styles.statementStatLabel}>Net</Text>
                      <Text
                        style={[styles.statementStatVal, { color: colors.text }]}
                        numberOfLines={1}
                        adjustsFontSizeToFit
                        minimumFontScale={0.7}
                      >
                        {formatINR(preview.summary.balance)}
                      </Text>
                    </View>
                  </View>
                </View>
              )}

              <View style={styles.statementActionsRow}>
                <TouchableOpacity
                  style={[
                    styles.statementPrimaryBtn,
                    (Boolean(validationError) || Boolean(exportingFormat)) && styles.btnDisabled,
                  ]}
                  onPress={() => handleExport("pdf")}
                  disabled={Boolean(validationError) || Boolean(exportingFormat)}
                >
                  {exportingFormat === "pdf" ? (
                    <ActivityIndicator size="small" color={colors.white} />
                  ) : (
                    <Ionicons name="document-text-outline" size={18} color={colors.white} />
                  )}
                  <Text style={styles.statementPrimaryBtnText}>
                    {exportingFormat === "pdf" ? "Preparing PDF..." : "Download PDF"}
                  </Text>
                </TouchableOpacity>

                <TouchableOpacity
                  style={[
                    styles.statementSecondaryBtn,
                    (Boolean(validationError) || Boolean(exportingFormat)) && styles.btnDisabled,
                  ]}
                  onPress={() => handleExport("csv")}
                  disabled={Boolean(validationError) || Boolean(exportingFormat)}
                >
                  {exportingFormat === "csv" ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Ionicons name="download-outline" size={18} color={colors.primary} />
                  )}
                  <Text style={styles.statementSecondaryBtnText}>
                    {exportingFormat === "csv" ? "Exporting..." : "Download CSV"}
                  </Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
};
