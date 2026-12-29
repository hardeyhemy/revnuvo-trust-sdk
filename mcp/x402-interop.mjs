const PAYMENT_META_KEY = "x402/payment";
const PAYMENT_RESPONSE_META_KEY = "x402/payment-response";

function isRecord(value) {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function isPaymentRequired(value) {
  return isRecord(value) && (value.x402Version === 1 || value.x402Version === 2) && Array.isArray(value.accepts) && value.accepts.length > 0;
}

function decodeBase64Json(value) {
  if (typeof value !== "string" || !value.trim()) return null;
  try {
    const decoded = Buffer.from(value.trim(), "base64").toString("utf8");
    const parsed = JSON.parse(decoded);
    return isRecord(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

export async function readPaymentRequired(response) {
  const header = response.headers.get("PAYMENT-REQUIRED");
  if (header) {
    const fromHeader = decodeBase64Json(header);
    if (isPaymentRequired(fromHeader)) return { paymentRequired: fromHeader };
  }

  try {
    const body = await response.clone().json();
    if (isPaymentRequired(body)) return { paymentRequired: body };
  } catch {
    // Handle non-JSON and malformed 402 bodies below.
  }

  let detail = "The upstream service returned HTTP 402 without a valid x402 PaymentRequired challenge.";
  try {
    const raw = await response.clone().text();
    if (raw.trim()) detail += ` Response: ${raw.trim().slice(0, 300)}`;
  } catch {
    // Keep the safe default detail.
  }
  return { error: detail };
}

export function paymentRequiredToolResult(paymentRequired) {
  const encoded = JSON.stringify(paymentRequired);
  return {
    isError: true,
    structuredContent: paymentRequired,
    content: [{ type: "text", text: encoded }],
  };
}

function parsePaymentPayload(value) {
  if (typeof value === "string") {
    try {
      value = JSON.parse(value);
    } catch {
      value = decodeBase64Json(value);
    }
  }
  if (!isRecord(value) || ![1, 2].includes(value.x402Version) || !isRecord(value.payload)) return null;
  if (value.x402Version === 2 && !isRecord(value.accepted)) return null;
  if (value.x402Version === 1 && (typeof value.scheme !== "string" || typeof value.network !== "string")) return null;
  return value;
}

export function paymentHeadersFromMeta(meta) {
  const payload = parsePaymentPayload(meta?.[PAYMENT_META_KEY]);
  if (!payload) return {};
  const encoded = Buffer.from(JSON.stringify(payload), "utf8").toString("base64");
  return payload.x402Version === 2
    ? { "PAYMENT-SIGNATURE": encoded }
    : { "X-PAYMENT": encoded };
}

export function settlementMetaFromHeaders(headers) {
  const encoded = headers.get("PAYMENT-RESPONSE") ?? headers.get("X-PAYMENT-RESPONSE");
  if (!encoded) return undefined;
  const response = decodeBase64Json(encoded);
  return response ? { [PAYMENT_RESPONSE_META_KEY]: response } : undefined;
}

export function validateEndpoint(value) {
  let url;
  try {
    url = new URL(value);
  } catch {
    throw new Error("REVNUVO_ENDPOINT must be a valid URL.");
  }
  const localHost = ["localhost", "127.0.0.1", "::1"].includes(url.hostname);
  if (url.protocol !== "https:" && !(localHost && url.protocol === "http:")) {
    throw new Error("REVNUVO_ENDPOINT must use HTTPS (HTTP is allowed only for localhost test servers).");
  }
  if (url.username || url.password) throw new Error("REVNUVO_ENDPOINT must not contain embedded credentials.");
  return url.toString();
}
