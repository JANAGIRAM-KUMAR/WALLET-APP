import { useMemo } from "react";
import { View, Text } from "react-native";
import { createHomeStyles } from "../assets/styles/home.styles";
import { useTheme } from "../context/ThemeContext";
import { formatINR, parseSafeAmount } from "../lib/utils";

export const BalanceCard = ({ summary }) => {
  const { colors } = useTheme();
  const styles = useMemo(() => createHomeStyles(colors), [colors]);
  const balance = parseSafeAmount(summary?.balance);
  const income = Math.abs(parseSafeAmount(summary?.income));
  const expenses = Math.abs(parseSafeAmount(summary?.expenses));

  return (
    <View style={styles.balanceCard}>
      <Text style={styles.balanceTitle}>Total Balance</Text>
      <Text
        style={styles.balanceAmount}
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
      >
        {formatINR(balance)}
      </Text>
      <View style={styles.balanceStats}>
        <View style={styles.balanceStatItem}>
          <Text style={styles.balanceStatLabel}>Income</Text>
          <Text
            style={[styles.balanceStatAmount, { color: colors.income }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            +{formatINR(income)}
          </Text>
        </View>
        <View style={styles.statDivider} />
        <View style={styles.balanceStatItem}>
          <Text style={styles.balanceStatLabel}>Expenses</Text>
          <Text
            style={[styles.balanceStatAmount, { color: colors.expense }]}
            numberOfLines={1}
            adjustsFontSizeToFit
            minimumFontScale={0.7}
          >
            -{formatINR(expenses)}
          </Text>
        </View>
      </View>
    </View>
  );
};
