import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./server.ts";
import { sourceFromEnv } from "./source.ts";

try {
  const server = createServer(sourceFromEnv(process.env), { ministry: process.env.CHURCH_OPS_MINISTRY || "worship" });
  await server.connect(new StdioServerTransport());
} catch (error) {
  console.error((error as Error).message);
  process.exit(1);
}
