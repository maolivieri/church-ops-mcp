import { type DataSource, MONTH_PATTERN, monthRange } from "@church-ops-mcp/core";
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { buildAvailability, type AvailabilityView } from "./availability.ts";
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

async function loadAvailability(
  source: DataSource,
  ministryId: string,
  month: string,
  filters: { role?: string; volunteer?: string },
): Promise<AvailabilityView> {
  const { from, to } = monthRange(month);
  const [ministry, volunteers, services, unavailability, assignments] = await Promise.all([
    source.getMinistry(ministryId),
    source.getVolunteers(ministryId),
    source.getServices(from, to),
    source.getUnavailability(from, to),
    source.getAssignments(ministryId, from, to),
  ]);
  return buildAvailability({ ministry, month, services, volunteers, unavailability, assignments, ...filters });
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

  server.registerTool(
    "list_availability",
    {
      title: "Disponibilidade do mês",
      description:
        "For each service of the month and each role: who plays the role and is free that day (available) and who declared an absence (unavailable, with the note). `assigned: true` marks who is already scheduled at that service. Optional filters: role id, volunteer id. Suggests no one.",
      inputSchema: {
        ministry: z.string().min(1).describe("Ministry id, e.g. worship"),
        month: monthSchema.describe("Month, YYYY-MM"),
        role: z.string().min(1).optional().describe("Only this role id"),
        volunteer: z.string().min(1).optional().describe("Only this volunteer id"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ ministry, month, role, volunteer }) => {
      try {
        const view = await loadAvailability(source, ministry, month, {
          ...(role !== undefined && { role }),
          ...(volunteer !== undefined && { volunteer }),
        });
        return {
          content: [{ type: "text", text: json(view) }],
          structuredContent: view as unknown as Record<string, unknown>,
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
