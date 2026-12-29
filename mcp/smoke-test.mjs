import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";

const { version } = JSON.parse(await readFile(new URL("./package.json", import.meta.url), "utf8"));
const child = spawn("npm", ["exec", "--yes", "--package=revnuvo-trust-mcp@" + version, "--", "revnuvo-trust-mcp"], {
  stdio: ["pipe", "pipe", "inherit"],
});
let buffer = "";
let initialized = false;
let listed = false;
const timeout = setTimeout(() => {
  child.kill("SIGTERM");
  console.error("MCP startup smoke test timed out");
  process.exit(1);
}, 60000);

function send(message) {
  child.stdin.write(JSON.stringify(message) + "\n");
}
child.stdout.setEncoding("utf8");
child.stdout.on("data", chunk => {
  buffer += chunk;
  for (;;) {
    const index = buffer.indexOf("\n");
    if (index < 0) break;
    const line = buffer.slice(0, index).trim();
    buffer = buffer.slice(index + 1);
    if (!line) continue;
    let message;
    try { message = JSON.parse(line); } catch { continue; }
    if (message.id === 1 && message.result?.protocolVersion) {
      initialized = true;
      send({ jsonrpc: "2.0", method: "notifications/initialized" });
      send({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} });
    } else if (message.id === 2 && Array.isArray(message.result?.tools)) {
      const names = message.result.tools.map(tool => tool.name);
      if (!names.includes("trust_verify") || !names.includes("domain_trust")) {
        console.error("Unexpected MCP tools:", names);
        process.exitCode = 1;
      } else {
        listed = true;
        console.log("MCP startup verified; tools:", names.join(", "));
      }
      clearTimeout(timeout);
      child.kill("SIGTERM");
    }
  }
});
child.on("error", error => {
  clearTimeout(timeout);
  console.error(error);
  process.exit(1);
});
child.on("exit", code => {
  clearTimeout(timeout);
  if (!initialized || !listed) process.exitCode = 1;
  if (process.exitCode) console.error("MCP startup smoke test failed; exit:", code);
});
send({ jsonrpc: "2.0", id: 1, method: "initialize", params: {
  protocolVersion: "2025-03-26",
  capabilities: {},
  clientInfo: { name: "revnuvo-release-smoke-test", version: "1.0.0" }
} });
