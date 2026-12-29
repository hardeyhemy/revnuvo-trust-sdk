# Revnuvo Trust MCP

The `revnuvo-trust-mcp` package exposes the Revnuvo Trust API through an MCP STDIO server. It provides `trust_verify` and `domain_trust`.

## Install and run

```bash
npx -y --package=revnuvo-trust-mcp@0.1.9 revnuvo-trust
```

Configure it in your MCP client using a command/STDIO server entry:

```json
{
  "mcpServers": {
    "revnuvo-trust": {
      "command": "npx",
      "args": ["-y", "--package=revnuvo-trust-mcp@0.1.9", "revnuvo-trust"]
    }
  }
}
```

## Authentication and x402

- Set `REVNUVO_API_KEY` to use an API key.
- Without a key, the Trust API may return an x402 payment challenge. The MCP server returns the complete `PaymentRequired` object in both `structuredContent` and `content[0].text`, accepts the payer's retry metadata in `_meta["x402/payment"]`, forwards the signed payment to the API using the correct x402 HTTP header, and returns any settlement receipt in `_meta["x402/payment-response"]`.
- x402 payment is performed by the connected MCP client/wallet. The server does not hold or create payer keys.

The server supports x402 v2 (`PAYMENT-REQUIRED`, `PAYMENT-SIGNATURE`, `PAYMENT-RESPONSE`) and legacy v1 (`X-PAYMENT`, `X-PAYMENT-RESPONSE`) responses. Payment amount, asset, recipient and network are passed through from the API challenge; they are not hard-coded in the MCP server.

## Configuration

| Variable | Purpose | Default |
|---|---|---|
| `REVNUVO_ENDPOINT` | Trust verification endpoint | `https://api.revnuvo.site/v1/trust/verify` |
| `REVNUVO_API_KEY` | Optional API key | unset |
| `REVNUVO_TIMEOUT_MS` | Upstream request timeout (max 120000) | `15000` |

For security, `REVNUVO_ENDPOINT` must use HTTPS, except for localhost HTTP endpoints used in tests. API keys are not sent over non-HTTPS connections.

The package is STDIO-only. `api.revnuvo.site` is the x402 REST API, not a remote MCP endpoint.
