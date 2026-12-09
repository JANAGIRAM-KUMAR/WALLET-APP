import test from "node:test";
import assert from "node:assert/strict";
import {
  isValidTransactionId,
  parseTransactionPayload,
} from "../src/utils/transactionValidation.js";

test("parseTransactionPayload accepts valid expense and trims fields", () => {
  const result = parseTransactionPayload({
    user_id: "user_123",
    title: "  Coffee  ",
    amount: "-4.5",
    category: " Food & Drinks ",
  });

  assert.equal(result.error, undefined);
  assert.deepEqual(result.data, {
    user_id: "user_123",
    title: "Coffee",
    amount: -4.5,
    category: "Food & Drinks",
  });
});

test("parseTransactionPayload rejects zero, NaN, and blank strings", () => {
  assert.ok(
    parseTransactionPayload({
      user_id: "user_123",
      title: "   ",
      amount: 10,
      category: "Other",
    }).error
  );
  assert.ok(
    parseTransactionPayload({
      user_id: "user_123",
      title: "Lunch",
      amount: 0,
      category: "Food & Drinks",
    }).error
  );
  assert.ok(
    parseTransactionPayload({
      user_id: "user_123",
      title: "Lunch",
      amount: "abc",
      category: "Food & Drinks",
    }).error
  );
});

test("isValidTransactionId allows only positive digit IDs", () => {
  assert.equal(isValidTransactionId("42"), true);
  assert.equal(isValidTransactionId("42abc"), false);
  assert.equal(isValidTransactionId("-1"), false);
  assert.equal(isValidTransactionId(""), false);
});
