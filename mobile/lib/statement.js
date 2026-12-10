import { Platform, Share } from "react-native";
import { File, Paths } from "expo-file-system";
import * as Print from "expo-print";
import * as Sharing from "expo-sharing";
import { API_URL } from "../constants/api";
import { formatINR, parseSafeAmount } from "./utils";

const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_NAMES_SHORT = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const MONTH_NAMES_LONG = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];

/**
 * Format a Date instance into local YYYY-MM-DD without UTC day-shift.
 */
export function toIsoDateString(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

/**
 * Validate a strict YYYY-MM-DD calendar date string.
 */
export function isValidIsoDate(value) {
  if (typeof value !== "string") return false;
  const trimmed = value.trim();
  const match = ISO_DATE_RE.exec(trimmed);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

/**
 * Extract YYYY-MM-DD cleanly from SQL date or ISO timestamp values.
 */
export function extractTransactionDate(createdAt) {
  if (!createdAt) return "";
  if (createdAt instanceof Date) return toIsoDateString(createdAt);
  const str = String(createdAt).trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(str)) {
    return str.slice(0, 10);
  }
  const parsed = new Date(str);
  return Number.isNaN(parsed.getTime()) ? "" : toIsoDateString(parsed);
}

/**
 * Build a month period { key, label, shortLabel, from, to } from YYYY-MM.
 */
export function getMonthPeriod(yearMonth) {
  const [yStr, mStr] = String(yearMonth).split("-");
  const year = Number(yStr);
  const month = Number(mStr);
  const lastDay = new Date(year, month, 0).getDate();
  const from = `${yStr}-${mStr}-01`;
  const to = `${yStr}-${mStr}-${String(lastDay).padStart(2, "0")}`;
  return {
    key: `month:${yearMonth}`,
    monthKey: yearMonth,
    label: `${MONTH_NAMES_LONG[month - 1] || mStr} ${year}`,
    shortLabel: `${MONTH_NAMES_SHORT[month - 1] || mStr} ${year}`,
    from,
    to,
  };
}

/**
 * Build preset period bounds for Quick Filters.
 */
export function getPresetPeriod(presetKey, now = new Date()) {
  const today = toIsoDateString(now);
  const year = now.getFullYear();
  const monthIdx = now.getMonth();

  if (presetKey === "this_month") {
    const ym = `${year}-${String(monthIdx + 1).padStart(2, "0")}`;
    return { ...getMonthPeriod(ym), key: "this_month", label: "This Month" };
  }

  if (presetKey === "last_month") {
    const prev = new Date(year, monthIdx - 1, 1);
    const ym = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, "0")}`;
    return { ...getMonthPeriod(ym), key: "last_month", label: "Last Month" };
  }

  if (presetKey === "last_30_days") {
    const start = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29);
    return {
      key: "last_30_days",
      label: "Last 30 Days",
      from: toIsoDateString(start),
      to: today,
    };
  }

  return {
    key: "all_time",
    label: "All Time",
    from: null,
    to: null,
  };
}

/**
 * Collect selectable monthly periods from existing transactions plus recent 6 months.
 */
export function getSelectableMonths(transactions = [], now = new Date()) {
  const keys = new Set();
  for (let i = 0; i < 6; i += 1) {
    const dt = new Date(now.getFullYear(), now.getMonth() - i, 1);
    keys.add(`${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, "0")}`);
  }
  for (const tx of transactions) {
    const d = extractTransactionDate(tx?.created_at);
    if (d && d.length >= 7) {
      keys.add(d.slice(0, 7));
    }
  }
  return Array.from(keys)
    .sort((a, b) => b.localeCompare(a))
    .map((ym) => getMonthPeriod(ym));
}

/**
 * Compute filtered transactions and INR summary for a selected [from, to] period.
 */
export function filterTransactionsForPeriod(transactions = [], { from = null, to = null } = {}) {
  const filtered = [];
  let income = 0;
  let expenses = 0;

  for (const tx of transactions) {
    const dateStr = extractTransactionDate(tx?.created_at);
    if (from && (!dateStr || dateStr < from)) continue;
    if (to && (!dateStr || dateStr > to)) continue;
    filtered.push(tx);
    const amount = parseSafeAmount(tx?.amount);
    if (amount > 0) income += amount;
    else if (amount < 0) expenses += amount;
  }

  return {
    transactions: filtered,
    summary: {
      balance: Number((income + expenses).toFixed(2)),
      income: Number(income.toFixed(2)),
      expenses: Number(expenses.toFixed(2)),
      count: filtered.length,
    },
  };
}

/**
 * Fetch filtered statement data from the backend API with graceful local fallback.
 */
export async function fetchStatementForPeriod(
  userId,
  { from = null, to = null } = {},
  fallbackTransactions = [],
  getToken = null
) {
  if (!userId) {
    return filterTransactionsForPeriod(fallbackTransactions, { from, to });
  }

  const params = new URLSearchParams();
  if (from) params.set("from", from);
  if (to) params.set("to", to);
  const query = params.toString();
  const url = `${API_URL}/transactions/statement/${encodeURIComponent(userId)}${
    query ? `?${query}` : ""
  }`;

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 12000);

  try {
    const token = getToken ? await getToken() : null;
    const response = await fetch(url, {
      signal: controller.signal,
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
    });
    if (!response.ok) {
      throw new Error(`Statement endpoint returned ${response.status}`);
    }
    const payload = await response.json();
    if (!payload || !Array.isArray(payload.transactions)) {
      throw new Error("Invalid statement response");
    }
    const serverSummary = payload.summary || {};
    return {
      transactions: payload.transactions,
      summary: {
        balance: parseSafeAmount(serverSummary.balance),
        income: parseSafeAmount(serverSummary.income),
        expenses: parseSafeAmount(serverSummary.expenses),
        count: payload.transactions.length,
      },
    };
  } catch {
    return filterTransactionsForPeriod(fallbackTransactions, { from, to });
  } finally {
    clearTimeout(timeoutId);
  }
}

export function formatPeriodLabel({ from = null, to = null } = {}) {
  if (from && to) return `${from} to ${to}`;
  if (from) return `From ${from}`;
  if (to) return `Up to ${to}`;
  return "All Time";
}

function escapeCsvCell(value) {
  let str = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

export function buildStatementCsv(transactions, summary, period) {
  const periodLabel = formatPeriodLabel(period);
  const rows = [
    ["Wallet Account Statement", "Currency: INR"],
    ["Period", periodLabel],
    ["Total Income (INR)", parseSafeAmount(summary?.income).toFixed(2)],
    ["Total Expenses (INR)", Math.abs(parseSafeAmount(summary?.expenses)).toFixed(2)],
    ["Net Balance (INR)", parseSafeAmount(summary?.balance).toFixed(2)],
    [],
    ["Date", "Title", "Category", "Type", "Amount (INR)"],
  ];

  for (const tx of transactions || []) {
    const amt = parseSafeAmount(tx?.amount);
    rows.push([
      extractTransactionDate(tx?.created_at),
      tx?.title ?? "",
      tx?.category ?? "",
      amt >= 0 ? "Income" : "Expense",
      amt.toFixed(2),
    ]);
  }

  return `\uFEFF${rows.map((r) => r.map(escapeCsvCell).join(",")).join("\r\n")}`;
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function buildStatementHtml(transactions, summary, period, accountLabel = "") {
  const periodLabel = formatPeriodLabel(period);
  const items = Array.isArray(transactions) ? transactions : [];
  const rowsHtml =
    items.length > 0
      ? items
          .map((tx) => {
            const amt = parseSafeAmount(tx?.amount);
            const isIncome = amt >= 0;
            return `<tr>
              <td>${escapeHtml(extractTransactionDate(tx?.created_at))}</td>
              <td>${escapeHtml(tx?.title)}</td>
              <td>${escapeHtml(tx?.category)}</td>
              <td>${isIncome ? "Income" : "Expense"}</td>
              <td class="${isIncome ? "amt-in" : "amt-out"}">${isIncome ? "+" : "-"}${escapeHtml(
              formatINR(Math.abs(amt))
            )}</td>
            </tr>`;
          })
          .join("")
      : `<tr><td colspan="5" class="empty">No transactions found in this period.</td></tr>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>Wallet Account Statement (${escapeHtml(periodLabel)})</title>
<style>
  @page { margin: 18mm; }
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0F172A; margin: 0; padding: 24px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #4F46E5; padding-bottom: 14px; margin-bottom: 18px; }
  .brand { font-size: 22px; font-weight: 700; color: #4F46E5; }
  .sub { font-size: 12px; color: #64748B; margin-top: 4px; }
  .meta { font-size: 12px; color: #475569; text-align: right; line-height: 1.5; }
  .cards { display: flex; gap: 12px; margin-bottom: 20px; }
  .card { flex: 1; border: 1px solid #E2E8F0; border-radius: 10px; padding: 12px; background: #F8FAFC; }
  .card-label { font-size: 11px; color: #64748B; text-transform: uppercase; letter-spacing: 0.4px; }
  .card-val { font-size: 17px; font-weight: 700; margin-top: 4px; }
  .amt-in { color: #059669; font-weight: 600; text-align: right; }
  .amt-out { color: #E11D48; font-weight: 600; text-align: right; }
  table { width: 100%; border-collapse: collapse; font-size: 12px; }
  th { background: #EEF2FF; color: #312E81; text-align: left; padding: 10px 8px; border-bottom: 1px solid #C7D2FE; }
  th:last-child { text-align: right; }
  td { padding: 9px 8px; border-bottom: 1px solid #E2E8F0; }
  .empty { text-align: center; color: #64748B; padding: 24px; }
</style>
</head>
<body>
  <div class="header">
    <div>
      <div class="brand">Wallet Account Statement</div>
      <div class="sub">Currency: INR (&#8377;) &bull; Period: ${escapeHtml(periodLabel)}</div>
    </div>
    <div class="meta">
      ${accountLabel ? `<div>Account: <strong>${escapeHtml(accountLabel)}</strong></div>` : ""}
      <div>Transactions: <strong>${items.length}</strong></div>
      <div>Generated: ${escapeHtml(toIsoDateString(new Date()))}</div>
    </div>
  </div>
  <div class="cards">
    <div class="card"><div class="card-label">Net Balance</div><div class="card-val">${escapeHtml(
      formatINR(summary?.balance)
    )}</div></div>
    <div class="card"><div class="card-label">Total Income</div><div class="card-val" style="color:#059669">+${escapeHtml(
      formatINR(Math.abs(parseSafeAmount(summary?.income)))
    )}</div></div>
    <div class="card"><div class="card-label">Total Expenses</div><div class="card-val" style="color:#E11D48">-${escapeHtml(
      formatINR(Math.abs(parseSafeAmount(summary?.expenses)))
    )}</div></div>
  </div>
  <table>
    <thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Type</th><th>Amount (INR)</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`;
}

function getFileBaseName(period) {
  const { from, to } = period || {};
  if (from && to) return `wallet-statement-${from}_to_${to}`;
  if (from) return `wallet-statement-from-${from}`;
  if (to) return `wallet-statement-to-${to}`;
  return "wallet-statement-all-time";
}

function triggerWebDownload(content, mimeType, fileName) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function printHtmlOnWeb(html) {
  return new Promise((resolve) => {
    const iframe = document.createElement("iframe");
    iframe.style.position = "fixed";
    iframe.style.right = "0";
    iframe.style.bottom = "0";
    iframe.style.width = "0";
    iframe.style.height = "0";
    iframe.style.border = "0";
    document.body.appendChild(iframe);

    const doc = iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      triggerWebDownload(html, "text/html;charset=utf-8;", "wallet-statement.html");
      resolve();
      return;
    }

    doc.open();
    doc.write(html);
    doc.close();

    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } finally {
        setTimeout(() => {
          if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
        }, 1500);
        resolve();
      }
    }, 150);
  });
}

/**
 * Generate and download/share the statement as a CSV spreadsheet.
 */
export async function exportStatementCsv({ transactions, summary, period }) {
  const csv = buildStatementCsv(transactions, summary, period);
  const fileName = `${getFileBaseName(period)}.csv`;

  if (Platform.OS === "web" && typeof document !== "undefined") {
    triggerWebDownload(csv, "text/csv;charset=utf-8;", fileName);
    return;
  }

  const csvFile = new File(Paths.cache, fileName);
  csvFile.create({ overwrite: true });
  await csvFile.write(csv);

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(csvFile.uri, {
      mimeType: "text/csv",
      dialogTitle: "Save Wallet Statement (CSV)",
      UTI: "public.comma-separated-values-text",
    });
  } else {
    await Share.share({
      title: fileName,
      url: csvFile.uri,
      message: `Wallet Statement (${formatPeriodLabel(period)})`,
    });
  }
}

/**
 * Generate and download/share the statement as a PDF document.
 */
export async function exportStatementPdf({ transactions, summary, period, accountLabel = "" }) {
  const html = buildStatementHtml(transactions, summary, period, accountLabel);
  const fileName = `${getFileBaseName(period)}.pdf`;

  if (Platform.OS === "web" && typeof document !== "undefined") {
    await printHtmlOnWeb(html);
    return;
  }

  const { uri } = await Print.printToFileAsync({ html });
  let shareUri = uri;
  try {
    const srcFile = new File(uri);
    const namedFile = new File(Paths.cache, fileName);
    srcFile.copySync(namedFile, { overwrite: true });
    shareUri = namedFile.uri;
  } catch {
    shareUri = uri;
  }

  if (await Sharing.isAvailableAsync()) {
    await Sharing.shareAsync(shareUri, {
      mimeType: "application/pdf",
      dialogTitle: "Save Wallet Statement (PDF)",
      UTI: "com.adobe.pdf",
    });
  } else {
    await Print.printAsync({ html });
  }
}
