#!/usr/bin/env node
/** Revnuvo Trust MCP server. Published package uses STDIO transport. */
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";
import {
  paymentHeadersFromMeta,
  paymentRequiredToolResult,
  readPaymentRequired,
  settlementMetaFromHeaders,
  validateEndpoint,
} from "./x402-interop.mjs";

const ENDPOINT = validateEndpoint(process.env.REVNUVO_ENDPOINT ?? "https://api.revnuvo.site/v1/trust/verify");
const REQUEST_TIMEOUT_MS = Number.parseInt(process.env.REVNUVO_TIMEOUT_MS ?? "15000", 10);
const TIMEOUT_MS = Number.isFinite(REQUEST_TIMEOUT_MS) && REQUEST_TIMEOUT_MS > 0 ? Math.min(REQUEST_TIMEOUT_MS, 120000) : 15000;
const PACKAGE_VERSION = "0.1.9";

async function callTrust(payload, requestMeta = {}) {
  const headers = { "content-type": "application/json", ...paymentHeadersFromMeta(requestMeta) };
  if (process.env.REVNUVO_API_KEY) headers["X-Revnuvo-Key"] = process.env.REVNUVO_API_KEY;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });

    if (response.status === 402) {
      const challenge = await readPaymentRequired(response);
      if (challenge.paymentRequired) return paymentRequiredToolResult(challenge.paymentRequired);
      return { isError: true, content: [{ type: "text", text: challenge.error }] };
    }

    if (!response.ok) {
      const detail = (await response.text().catch(() => "")).trim().slice(0, 300);
      return { isError: true, content: [{ type: "text", text: `Trust API error ${response.status}${detail ? `: ${detail}` : ""}` }] };
    }

    const raw = await response.text();
    let result;
    try {
      result = raw ? JSON.parse(raw) : {};
    } catch {
      result = { response: raw };
    }
    const settlementMeta = settlementMetaFromHeaders(response.headers);
    return {
      content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
      ...(settlementMeta ? { _meta: settlementMeta } : {}),
    };
  } catch (error) {
    if (controller.signal.aborted) {
      return { isError: true, content: [{ type: "text", text: `Trust API request timed out after ${TIMEOUT_MS}ms.` }] };
    }
    return { isError: true, content: [{ type: "text", text: `Trust API request failed: ${error instanceof Error ? error.message : "unknown network error"}` }] };
  } finally {
    clearTimeout(timer);
  }
}

const server = new McpServer({ name: "revnuvo-trust", version: PACKAGE_VERSION });

server.tool(
  "trust_verify",
  "Verify a company/domain: legal-entity resolution, beneficial ownership, sanctions/PEP flags and fraud signals. Payment requirements are returned in the x402 MCP format when required.",
  {
    domain: z.string().optional().describe("Domain, e.g. example.com"),
    name: z.string().optional().describe("Legal or trade name, e.g. Example Ltd"),
    jurisdiction_hint: z.string().optional().describe("ISO jurisdiction hint, e.g. US-DE, GB"),
  },
  async ({ domain, name, jurisdiction_hint }, extra) => {
    if (!domain && !name) return { isError: true, content: [{ type: "text", text: "Provide domain or name." }] };
    return callTrust({ domain, name, jurisdiction_hint }, extra?._meta ?? {});
  }
);

server.tool(
  "domain_trust",
  "DNS/infrastructure trust signals for a domain: age, fingerprints and fraud indicators.",
  { domain: z.string().min(1).describe("Domain to assess") },
  async ({ domain }, extra) => callTrust({ domain, mode: "domain_trust" }, extra?._meta ?? {})
);

await server.connect(new StdioServerTransport());
console.error(`revnuvo-trust MCP server ${PACKAGE_VERSION} running on stdio`);
