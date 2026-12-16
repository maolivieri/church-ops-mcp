import { type DataSource, MONTH_PATTERN, monthRange } from "@church-ops-mcp/core";
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { buildRoster, buildSchedule, type ScheduleView } from "./schedule.ts";

export interface ServerOptions {
  /** Ministry used by the resources, which take no ministry parameter. */
  ministry?: string;
}

const monthSchema = z.string().regex(MONTH_PATTERN, "month must look like YYYY-MM, e.g. 2027-01");

async function loadSchedule(source: DataSource, ministryId: string, month: string): Promise<ScheduleView> {
  const { from, to } = monthRange(month);
  const [ministry, volunteers, services, assignments] = await Promise.all([
    source.getMinistry(ministryId),
    source.getVolunteers(ministryId),
    source.getServices(from, to),
    source.getAssignments(ministryId, from, to),
  ]);
  return buildSchedule({ ministry, month, services, assignments, volunteers });
}

const json = (value: unknown) => JSON.stringify(value, null, 2);

/** The MCP server over a data source. Read-only: it only lays out what the source returns. */
export function createServer(source: DataSource, options: ServerOptions = {}): McpServer {
  const defaultMinistry = options.ministry ?? "worship";
  const server = new McpServer({ name: "church-ops", version: "0.1.0" });

  server.registerTool(
    "get_schedule",
    {
      title: "Escala do mês",
      description:
        "A ministry's schedule for a month: each service (date, time), who is in each role (first names) and how many seats are still open.",
      inputSchema: {
        ministry: z.string().min(1).describe("Ministry id, e.g. worship"),
        month: monthSchema.describe("Month, YYYY-MM"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ ministry, month }) => {
      try {
        const schedule = await loadSchedule(source, ministry, month);
        return {
          content: [{ type: "text", text: json(schedule) }],
          structuredContent: schedule as unknown as Record<string, unknown>,
        };
      } catch (error) {
        return { isError: true, content: [{ type: "text", text: (error as Error).message }] };
      }
    },
  );

  server.registerResource(
    "roster",
    "church-ops://roster",
    {
      title: "Funções e quem as exerce",
      description: "The configured ministry's roles, seats per service and who plays each (first names).",
      mimeType: "application/json",
    },
    async (uri) => {
      const [ministry, volunteers] = await Promise.all([
        source.getMinistry(defaultMinistry),
        source.getVolunteers(defaultMinistry),
      ]);
      return { contents: [{ uri: uri.href, mimeType: "application/json", text: json(buildRoster(ministry, volunteers)) }] };
    },
  );

  server.registerResource(
    "schedule",
    new ResourceTemplate("church-ops://schedule/{yyyy-mm}", { list: undefined }),
    {
      title: "Escala de um mês",
      description: "Same content as get_schedule, for the configured ministry.",
      mimeType: "application/json",
    },
    async (uri, variables) => {
      const month = monthSchema.parse(String(variables["yyyy-mm"]));
      const schedule = await loadSchedule(source, defaultMinistry, month);
      return { contents: [{ uri: uri.href, mimeType: "application/json", text: json(schedule) }] };
    },
  );

  return server;
}
