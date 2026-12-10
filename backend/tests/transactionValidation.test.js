import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  buildStatementCsv,
  buildStatementHtml,
  isValidTransactionId,
  parseStatementDateRange,
  parseTransactionPayload,
} from "../src/utils/transactionValidation.js";
import {
  decodeClerkFrontendApi,
  verifyRs256JwtWithJwk,
} from "../src/utils/clerkAuth.js";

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

test("parseTransactionPayload supports updates without user_id when requireUserId is false", () => {
  const result = parseTransactionPayload(
    {
      title: "  Dinner  ",
      amount: "18.75",
      category: " Food & Drinks ",
    },
    { requireUserId: false }
  );

  assert.equal(result.error, undefined);
  assert.deepEqual(result.data, {
    title: "Dinner",
    amount: 18.75,
    category: "Food & Drinks",
  });
});

test("isValidTransactionId allows only positive digit IDs", () => {
  assert.equal(isValidTransactionId("42"), true);
  assert.equal(isValidTransactionId("42abc"), false);
  assert.equal(isValidTransactionId("-1"), false);
  assert.equal(isValidTransactionId(""), false);
});

test("parseStatementDateRange validates monthly and custom periods", () => {
  assert.deepEqual(parseStatementDateRange({ month: "2026-02" }), {
    data: { from: "2026-02-01", to: "2026-02-28" },
  });
  assert.deepEqual(parseStatementDateRange({ from: "2026-12-01", to: "2026-12-10" }), {
    data: { from: "2026-12-01", to: "2026-12-10" },
  });
  assert.deepEqual(parseStatementDateRange({}), {
    data: { from: null, to: null },
  });
  assert.ok(parseStatementDateRange({ from: "2026-02-30" }).error);
  assert.ok(parseStatementDateRange({ from: "2026-12-15", to: "2026-12-10" }).error);
  assert.ok(parseStatementDateRange({ month: "2026-13" }).error);
});

test("buildStatementCsv and buildStatementHtml format INR and escape untrusted input", () => {
  const txs = [
    {
      created_at: "2026-12-10",
      title: "=HYPERLINK(\"evil\")",
      category: "Food & Drinks, Dining",
      amount: "-450.5",
    },
    {
      created_at: "2026-12-01",
      title: "<Salary>",
      category: "Income",
      amount: "25000",
    },
  ];
  const summary = { balance: 24549.5, income: 25000, expenses: -450.5 };

  const csv = buildStatementCsv(txs, summary, { from: "2026-12-01", to: "2026-12-10" });
  assert.match(csv, /Currency: INR/);
  assert.match(csv, /2026-12-01 to 2026-12-10/);
  assert.match(csv, /"'=HYPERLINK\(""evil""\)"/);
  assert.match(csv, /"Food & Drinks, Dining"/);

  const html = buildStatementHtml(txs, summary, {
    from: "2026-12-01",
    to: "2026-12-10",
    accountLabel: "Test User",
  });
  assert.match(html, /Currency: INR/);
  assert.match(html, /&lt;Salary&gt;/);
  assert.match(html, /&#8377;25,000\.00/);
});

test("parseTransactionPayload rejects overly long fields and database-overflow amounts", () => {
  assert.ok(
    parseTransactionPayload({
      user_id: "user_123",
      title: "x".repeat(256),
      amount: 100,
      category: "Other",
    }).error
  );
  assert.ok(
    parseTransactionPayload({
      user_id: "user_123",
      title: "Salary",
      amount: 100_000_000,
      category: "Income",
    }).error
  );
  assert.equal(
    parseTransactionPayload({
      user_id: "user_123",
      title: "Rent",
      amount: -12000,
      category: "Bills",
      created_at: "2026-11-28",
    }).data.created_at,
    "2026-11-28"
  );
  assert.ok(
    parseTransactionPayload({
      user_id: "user_123",
      title: "Rent",
      amount: -12000,
      category: "Bills",
      created_at: "2026-02-30",
    }).error
  );
});

test("decodeClerkFrontendApi validates pk_test and pk_live keys", () => {
  const encoded = Buffer.from("example-app.clerk.accounts.dev$", "utf8").toString("base64");
  assert.equal(decodeClerkFrontendApi(`pk_test_${encoded}`), "https://example-app.clerk.accounts.dev");
  assert.equal(decodeClerkFrontendApi("sk_test_invalid"), null);
  assert.equal(decodeClerkFrontendApi("pk_foo_invalid"), null);
});

test("verifyRs256JwtWithJwk verifies valid signatures and rejects tampered, expired, or wrong-issuer tokens", () => {
  const { publicKey, privateKey } = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = publicKey.export({ format: "jwk" });
  const nowSec = 1_700_000_000;

  const signJwt = (header, payload) => {
    const h = Buffer.from(JSON.stringify(header)).toString("base64url");
    const p = Buffer.from(JSON.stringify(payload)).toString("base64url");
    const sig = crypto.sign("RSA-SHA256", Buffer.from(`${h}.${p}`), privateKey).toString("base64url");
    return `${h}.${p}.${sig}`;
  };

  const issuer = "https://example.clerk.accounts.dev";
  const validToken = signJwt(
    { alg: "RS256", typ: "JWT" },
    { sub: "user_abc", iss: issuer, exp: nowSec + 60, nbf: nowSec - 10 }
  );
  const claims = verifyRs256JwtWithJwk(validToken, { jwk, expectedIssuer: issuer, nowSec });
  assert.equal(claims.sub, "user_abc");

  const expiredToken = signJwt(
    { alg: "RS256", typ: "JWT" },
    { sub: "user_abc", iss: issuer, exp: nowSec - 10 }
  );
  assert.throws(() => verifyRs256JwtWithJwk(expiredToken, { jwk, expectedIssuer: issuer, nowSec }));

  const wrongIssToken = signJwt(
    { alg: "RS256", typ: "JWT" },
    { sub: "user_abc", iss: "https://evil.example.com", exp: nowSec + 60 }
  );
  assert.throws(() => verifyRs256JwtWithJwk(wrongIssToken, { jwk, expectedIssuer: issuer, nowSec }));

  const algNoneToken = signJwt(
    { alg: "none", typ: "JWT" },
    { sub: "user_abc", iss: issuer, exp: nowSec + 60 }
  );
  assert.throws(() => verifyRs256JwtWithJwk(algNoneToken, { jwk, expectedIssuer: issuer, nowSec }));

  const [h, p, s] = validToken.split(".");
  const tamperedToken = `${h}.${p}.${s.slice(0, -2)}AA`;
  assert.throws(() => verifyRs256JwtWithJwk(tamperedToken, { jwk, expectedIssuer: issuer, nowSec }));
});
