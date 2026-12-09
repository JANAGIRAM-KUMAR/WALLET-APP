/**
 * Validate and normalize transaction creation payload.
 */
export function parseTransactionPayload(body) {
  const { user_id, title, amount, category } = body || {};
  const trimmedTitle = typeof title === "string" ? title.trim() : "";
  const trimmedCategory = typeof category === "string" ? category.trim() : "";
  const parsedAmount = Number(amount);

  if (
    !trimmedTitle ||
    !user_id ||
    !trimmedCategory ||
    amount === undefined ||
    !Number.isFinite(parsedAmount) ||
    parsedAmount === 0
  ) {
    return { error: "All fields are required with a non-zero amount" };
  }

  return {
    data: {
      user_id,
      title: trimmedTitle,
      amount: parsedAmount,
      category: trimmedCategory,
    },
  };
}

/**
 * Validate numeric database primary key parameter.
 */
export function isValidTransactionId(id) {
  return typeof id === "string" && /^\d+$/.test(id);
}
