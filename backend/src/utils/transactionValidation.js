const MAX_FIELD_LENGTH = 255;
const MAX_AMOUNT = 99_999_999.99;
const ISO_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_RE = /^(\d{4})-(\d{2})$/;

function isValidCalendarDate(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year &&
    date.getUTCMonth() === month - 1 &&
    date.getUTCDate() === day
  );
}

function parseIsoDate(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const normalized = /^\d{4}-\d{2}-\d{2}T/.test(trimmed) ? trimmed.slice(0, 10) : trimmed;
  const match = ISO_DATE_RE.exec(normalized);
  if (!match || !isValidCalendarDate(Number(match[1]), Number(match[2]), Number(match[3]))) {
    return undefined;
  }
  return normalized;
}

/**
 * Validate and normalize transaction create/update payload.
 */
export function parseTransactionPayload(body, { requireUserId = true } = {}) {
  const { user_id, title, amount, category, created_at } = body || {};
  const trimmedTitle = typeof title === "string" ? title.trim() : "";
  const trimmedCategory = typeof category === "string" ? category.trim() : "";
  const parsedAmount = Number(amount);

  if (
    !trimmedTitle ||
    (requireUserId && !user_id) ||
    !trimmedCategory ||
    amount === undefined ||
    !Number.isFinite(parsedAmount) ||
    parsedAmount === 0
  ) {
    return { error: "All fields are required with a non-zero amount" };
  }

  if (trimmedTitle.length > MAX_FIELD_LENGTH || trimmedCategory.length > MAX_FIELD_LENGTH) {
    return { error: `Title and category must be ${MAX_FIELD_LENGTH} characters or less` };
  }

  if (Math.abs(parsedAmount) > MAX_AMOUNT) {
    return { error: `Amount must not exceed ${MAX_AMOUNT.toFixed(2)}` };
  }

  let parsedDate = null;
  if (created_at !== undefined && created_at !== null && String(created_at).trim() !== "") {
    parsedDate = parseIsoDate(String(created_at));
    if (parsedDate === undefined) {
      return { error: "Invalid transaction date. Expected YYYY-MM-DD." };
    }
  }

  return {
    data: {
      ...(user_id ? { user_id } : {}),
      title: trimmedTitle,
      amount: Number(parsedAmount.toFixed(2)),
      category: trimmedCategory,
      ...(parsedDate ? { created_at: parsedDate } : {}),
    },
  };
}

/**
 * Validate numeric database primary key parameter.
 */
export function isValidTransactionId(id) {
  return typeof id === "string" && /^\d+$/.test(id);
}

/**
 * Validate optional statement period filters (?from=YYYY-MM-DD&to=YYYY-MM-DD or ?month=YYYY-MM).
 */
export function parseStatementDateRange(query = {}) {
  const rawMonth = typeof query?.month === "string" ? query.month.trim() : "";
  let from = typeof query?.from === "string" ? query.from.trim() : "";
  let to = typeof query?.to === "string" ? query.to.trim() : "";

  if (rawMonth && !from && !to) {
    const match = MONTH_RE.exec(rawMonth);
    if (!match) {
      return { error: "Invalid month parameter. Expected YYYY-MM." };
    }
    const year = Number(match[1]);
    const month = Number(match[2]);
    if (month < 1 || month > 12) {
      return { error: "Invalid month parameter. Expected YYYY-MM." };
    }
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    from = `${rawMonth}-01`;
    to = `${rawMonth}-${String(lastDay).padStart(2, "0")}`;
  }

  for (const [label, val] of [
    ["from", from],
    ["to", to],
  ]) {
    if (!val) continue;
    const match = ISO_DATE_RE.exec(val);
    if (!match || !isValidCalendarDate(Number(match[1]), Number(match[2]), Number(match[3]))) {
      return { error: `Invalid '${label}' date. Expected YYYY-MM-DD.` };
    }
  }

  if (from && to && from > to) {
    return { error: "Start date ('from') cannot be after end date ('to')." };
  }

  return {
    data: {
      from: from || null,
      to: to || null,
    },
  };
}

function escapeCsvCell(value) {
  let str = value == null ? "" : String(value);
  // Neutralize spreadsheet formula prefixes
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  return /[",\n\r]/.test(str) ? `"${str.replace(/"/g, '""')}"` : str;
}

function formatInrPlain(value) {
  const num = Number(value);
  return Number.isFinite(num) ? num.toFixed(2) : "0.00";
}

function formatDateIso(value) {
  if (!value) return "";
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const str = String(value);
  return /^\d{4}-\d{2}-\d{2}/.test(str) ? str.slice(0, 10) : str;
}

/**
 * Render filtered transactions and INR summary as an RFC-4180 CSV statement.
 */
export function buildStatementCsv(transactions, summary, { from = null, to = null } = {}) {
  const periodLabel = from && to ? `${from} to ${to}` : from ? `From ${from}` : to ? `Up to ${to}` : "All Time";
  const rows = [
    ["Wallet Account Statement", "Currency: INR"],
    ["Period", periodLabel],
    ["Total Income (INR)", formatInrPlain(summary?.income)],
    ["Total Expenses (INR)", formatInrPlain(Math.abs(Number(summary?.expenses) || 0))],
    ["Net Balance (INR)", formatInrPlain(summary?.balance)],
    [],
    ["Date", "Title", "Category", "Type", "Amount (INR)"],
  ];

  for (const item of transactions || []) {
    const amount = Number(item?.amount) || 0;
    rows.push([
      formatDateIso(item?.created_at),
      item?.title ?? "",
      item?.category ?? "",
      amount >= 0 ? "Income" : "Expense",
      formatInrPlain(amount),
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

function formatInrDisplay(value) {
  const num = Number(value);
  const safe = Number.isFinite(num) ? num : 0;
  const formatted = Math.abs(safe).toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return safe < 0 ? `-&#8377;${formatted}` : `&#8377;${formatted}`;
}

/**
 * Render filtered transactions and INR summary as printable HTML suitable for PDF generation.
 */
export function buildStatementHtml(transactions, summary, { from = null, to = null, accountLabel = "" } = {}) {
  const periodLabel = from && to ? `${from} to ${to}` : from ? `From ${from}` : to ? `Up to ${to}` : "All Time";
  const items = Array.isArray(transactions) ? transactions : [];
  const rowsHtml =
    items.length > 0
      ? items
          .map((item) => {
            const amount = Number(item?.amount) || 0;
            const isIncome = amount >= 0;
            return `<tr>
              <td>${escapeHtml(formatDateIso(item?.created_at))}</td>
              <td>${escapeHtml(item?.title)}</td>
              <td>${escapeHtml(item?.category)}</td>
              <td>${isIncome ? "Income" : "Expense"}</td>
              <td class="${isIncome ? "amt-in" : "amt-out"}">${isIncome ? "+" : "-"}${formatInrDisplay(Math.abs(amount))}</td>
            </tr>`;
          })
          .join("")
      : `<tr><td colspan="5" class="empty">No transactions found in this period.</td></tr>`;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8" />
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0F172A; margin: 28px; }
  .header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #4F46E5; padding-bottom: 14px; margin-bottom: 18px; }
  .brand { font-size: 22px; font-weight: 700; color: #4F46E5; }
  .meta { font-size: 12px; color: #475569; text-align: right; line-height: 1.5; }
  .cards { display: flex; gap: 12px; margin-bottom: 20px; }
  .card { flex: 1; border: 1px solid #E2E8F0; border-radius: 10px; padding: 12px; background: #F8FAFC; }
  .card-label { font-size: 11px; color: #64748B; text-transform: uppercase; letter-spacing: 0.4px; }
  .card-val { font-size: 18px; font-weight: 700; margin-top: 4px; }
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
      <div style="font-size:12px;color:#64748B;margin-top:4px;">Currency: INR (&#8377;) &bull; Period: ${escapeHtml(periodLabel)}</div>
    </div>
    <div class="meta">
      ${accountLabel ? `<div>Account: <strong>${escapeHtml(accountLabel)}</strong></div>` : ""}
      <div>Transactions: <strong>${items.length}</strong></div>
      <div>Generated: ${escapeHtml(new Date().toISOString().slice(0, 10))}</div>
    </div>
  </div>
  <div class="cards">
    <div class="card"><div class="card-label">Net Balance</div><div class="card-val">${formatInrDisplay(summary?.balance)}</div></div>
    <div class="card"><div class="card-label">Total Income</div><div class="card-val" style="color:#059669">+${formatInrDisplay(Math.abs(Number(summary?.income) || 0))}</div></div>
    <div class="card"><div class="card-label">Total Expenses</div><div class="card-val" style="color:#E11D48">-${formatInrDisplay(Math.abs(Number(summary?.expenses) || 0))}</div></div>
  </div>
  <table>
    <thead><tr><th>Date</th><th>Description</th><th>Category</th><th>Type</th><th>Amount (INR)</th></tr></thead>
    <tbody>${rowsHtml}</tbody>
  </table>
</body>
</html>`;
}
