# Revnuvo Trust SDK

**MCP server + Python client for the [Revnuvo Trust API](https://www.revnuvo.site/products/trust)** — let any AI agent or application verify companies, domains and counterparties *before* transacting with them.

- Entity resolution across **200+ jurisdictions**
- **UBO** (ultimate beneficial owner) discovery to 25%
- **Sanctions / PEP screening**
- DNS-fingerprint **0–100 fraud scoring**
- Sub-200ms responses, Cloudflare edge
- **x402-native payments** — payment terms are supplied by the live API challenge; no account required for payer-supported flows

> Why it matters: agents now transact autonomously. Revnuvo is the trust check *before* the payment — who is this counterparty, are they sanctioned, does their DNS fingerprint look like fraud?

## Live endpoints

| Surface | URL |
|---|---|
| Trust API (x402) | `POST https://api.revnuvo.site/v1/trust/verify` |
| Service info | `GET https://api.revnuvo.site/` |
| Machine discovery | https://revnuvo.site/llms.txt |
| x402 payment spec | https://revnuvo.site/.well-known/x402.json |

Unpaid `POST /v1/trust/verify` returns **HTTP 402** with a self-describing x402 payment challenge.

## Packages

### MCP server — `revnuvo-trust-mcp` (npm, see [`mcp/`](mcp/))

The published MCP package uses **STDIO transport only**; it does not expose a remote HTTP MCP endpoint. `api.revnuvo.site` is the x402 REST API, not an MCP server.

For unpaid calls, an x402-capable MCP client receives the complete payment challenge, submits its signed payment in `_meta["x402/payment"]`, and retries. The STDIO server forwards the signed payment to the Trust API and relays any settlement receipt. The package supports x402 v2 and legacy v1 challenge headers.

```json
{
  "mcpServers": {
    "revnuvo-trust": {
      "command": "npx",
      "args": ["-y", "revnuvo-trust-mcp"]
    }
  }
}
```

Tools: `trust_verify` (full verification) · `domain_trust` (quick domain-level signals).

### Python client — `revnuvo-trust` (PyPI, see [`python/`](python/))

```python
from revnuvo_trust import TrustClient

client = TrustClient()                    # x402 pay-per-call mode
# client = TrustClient(api_key="rnv_...") # free tier / subscription
print(client.verify("example.com"))
```

```bash
revnuvo-trust example.com
```

## Payment modes

1. **x402 pay-per-call** — payment requirements (amount, asset, network and recipient) are returned by the live API challenge.
2. **API key** — [free tier: 100 calls/month](https://www.revnuvo.site) or paid subscriptions.

## Registry submissions

This repo is the source of truth for:
- Official MCP Registry manifest: [`server.json`](server.json)
- Smithery: [`smithery.yaml`](smithery.yaml)
- npm package: [`mcp/`](mcp/) · PyPI package: [`python/`](python/)

## License

MIT © Revnuvo Technologies Ltd
