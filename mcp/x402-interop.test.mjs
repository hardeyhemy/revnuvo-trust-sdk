import test from "node:test";
import assert from "node:assert/strict";
import {
  paymentHeadersFromMeta,
  paymentRequiredToolResult,
  readPaymentRequired,
  settlementMetaFromHeaders,
  validateEndpoint,
} from "./x402-interop.mjs";

const v2 = {
  x402Version: 2,
  error: "Payment required",
  resource: { url: "https://api.example.test/verify" },
  accepts: [{ scheme: "exact", network: "eip155:84532", amount: "5000000", asset: "0xabc", payTo: "0xdef", maxTimeoutSeconds: 60 }],
};

test("reads x402 v2 challenge from PAYMENT-REQUIRED header", async () => {
  const response = new Response("{}", { status: 402, headers: { "PAYMENT-REQUIRED": Buffer.from(JSON.stringify(v2)).toString("base64") } });
  assert.deepEqual((await readPaymentRequired(response)).paymentRequired, v2);
});

test("reads legacy v1 challenge from JSON body", async () => {
  const v1 = { x402Version: 1, accepts: [{ scheme: "exact", network: "polygon-amoy", maxAmountRequired: "5000000", payTo: "0xdef" }] };
  const response = new Response(JSON.stringify(v1), { status: 402 });
  assert.deepEqual((await readPaymentRequired(response)).paymentRequired, v1);
});

test("handles non-JSON 402 response without throwing", async () => {
  const response = new Response("<html>payment gateway error</html>", { status: 402, headers: { "content-type": "text/html" } });
  const result = await readPaymentRequired(response);
  assert.match(result.error, /HTTP 402/);
  assert.match(result.error, /payment gateway error/);
});

test("returns MCP PaymentRequired in both required representations", () => {
  const result = paymentRequiredToolResult(v2);
  assert.equal(result.isError, true);
  assert.deepEqual(result.structuredContent, v2);
  assert.deepEqual(JSON.parse(result.content[0].text), v2);
});

test("forwards v2 MCP payment metadata as PAYMENT-SIGNATURE", () => {
  const payload = { x402Version: 2, accepted: v2.accepts[0], payload: { signature: "sig" }, resource: v2.resource };
  const headers = paymentHeadersFromMeta({ "x402/payment": payload });
  assert.ok(headers["PAYMENT-SIGNATURE"]);
  assert.deepEqual(JSON.parse(Buffer.from(headers["PAYMENT-SIGNATURE"], "base64").toString("utf8")).payload, { signature: "sig" });
});

test("forwards legacy v1 MCP payment metadata as X-PAYMENT", () => {
  const payload = { x402Version: 1, scheme: "exact", network: "polygon-amoy", payload: { signature: "sig" } };
  const headers = paymentHeadersFromMeta({ "x402/payment": payload });
  assert.ok(headers["X-PAYMENT"]);
  assert.equal(headers["PAYMENT-SIGNATURE"], undefined);
});

test("returns decoded settlement data in MCP metadata", () => {
  const receipt = { success: true, transaction: "0x123", network: "eip155:84532", payer: "0xabc" };
  const headers = new Headers({ "PAYMENT-RESPONSE": Buffer.from(JSON.stringify(receipt)).toString("base64") });
  assert.deepEqual(settlementMetaFromHeaders(headers), { "x402/payment-response": receipt });
});

test("requires HTTPS except for localhost test endpoints", () => {
  assert.equal(validateEndpoint("https://api.example.test/verify"), "https://api.example.test/verify");
  assert.equal(validateEndpoint("http://127.0.0.1:8080/verify"), "http://127.0.0.1:8080/verify");
  assert.throws(() => validateEndpoint("http://example.test/verify"), /HTTPS/);
  assert.throws(() => validateEndpoint("https://user:pass@example.test/verify"), /credentials/);
});
