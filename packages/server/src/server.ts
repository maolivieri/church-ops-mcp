import { buildAttendanceReport, type DataSource, MONTH_PATTERN, monthRange } from "@church-ops-mcp/core";
import { McpServer, ResourceTemplate } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { parsePeriod } from "./attendance.ts";
import { buildAvailability, type AvailabilityView } from "./availability.ts";
import { buildRoster, buildSchedule, type ScheduleView } from "./schedule.ts";
import { parseDates, planUnavailability, resolveVolunteer } from "./unavailability.ts";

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

/** The MCP server over a data source. It lays out what the source returns; its one write, `record_unavailability`, saves only what the leader asked for. */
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

  server.registerTool(
    "record_unavailability",
    {
      title: "Registrar ausência",
      description:
        "Records days a volunteer cannot serve. `volunteer` is a first name or id; `dates` are YYYY-MM-DD (confirm the year with the leader, never guess). Days already recorded are not duplicated and keep their note. Use `dryRun: true` first to show what would be saved, then call again without it once the leader confirms. `assignedOn` is informative: days they are already scheduled; the schedule is not changed.",
      inputSchema: {
        ministry: z.string().min(1).describe("Ministry id, e.g. worship"),
        volunteer: z.string().min(1).describe("Volunteer first name (e.g. Jim) or exact id"),
        dates: z.array(z.string()).describe("Days, YYYY-MM-DD, 1 to 31"),
        note: z.string().min(1).optional().describe("Short note for all days, e.g. viagem"),
        dryRun: z.boolean().optional().describe("Only show what would be saved (default false)"),
      },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true },
    },
    async ({ ministry, volunteer, dates, note, dryRun }) => {
      try {
        const days = parseDates(dates);
        await source.getMinistry(ministry);
        const person = resolveVolunteer(volunteer, await source.getVolunteers(ministry));
        const from = days[0]!;
        const to = days[days.length - 1]!;
        const [existing, services, assignments] = await Promise.all([
          source.getUnavailability(from, to),
          source.getServices(from, to),
          source.getAssignments(ministry, from, to),
        ]);
        const { recorded, alreadyExisted } = planUnavailability({
          volunteerId: person.id,
          dates: days,
          ...(note !== undefined && { note }),
          existing,
        });
        const mine = new Set(assignments.filter((a) => a.volunteerId === person.id).map((a) => a.serviceId));
        const assignedOn = [
          ...new Set(services.filter((s) => mine.has(s.id) && days.includes(s.date)).map((s) => s.date)),
        ].sort();
        if (!dryRun && recorded.length > 0) await source.saveUnavailability(recorded);
        const result = {
          dryRun: dryRun === true,
          volunteer: { id: person.id, name: person.name },
          recorded: recorded.map((u) => u.date),
          alreadyExisted,
          ...(note !== undefined && { note }),
          assignedOn,
        };
        return {
          content: [{ type: "text", text: json(result) }],
          structuredContent: result as unknown as Record<string, unknown>,
        };
      } catch (error) {
        return { isError: true, content: [{ type: "text", text: (error as Error).message }] };
      }
    },
  );

  server.registerTool(
    "attendance_report",
    {
      title: "Frequência no período",
      description:
        "Per volunteer of the ministry, in a period (from/to inclusive, YYYY-MM-DD, at most 366 days): `scheduled` (once per service), `served`, `absent` (falta: scheduled and did not come), `pending` (scheduled, no attendance record yet) and `declaredAbsences` (ausência avisada: days of declared unavailability, scheduled or not). Falta and ausência avisada are different things. scheduled = served + absent + pending. Ordered by absent, then declaredAbsences. Only counts; judges no one. If church-ops refuses (leaders only), say so and show nothing else.",
      inputSchema: {
        ministry: z.string().min(1).describe("Ministry id, e.g. worship"),
        from: z.string().describe("First day, YYYY-MM-DD"),
        to: z.string().describe("Last day, YYYY-MM-DD (inclusive)"),
      },
      annotations: { readOnlyHint: true },
    },
    async ({ ministry, from, to }) => {
      try {
        const period = parsePeriod(from, to);
        const [volunteers, history, unavailability] = await Promise.all([
          source.getVolunteers(ministry),
          source.getHistory(ministry, period.from, period.to),
          source.getUnavailability(period.from, period.to),
        ]);
        const view = {
          ministry,
          from: period.from,
          to: period.to,
          volunteers: buildAttendanceReport({ volunteers, ...history, unavailability, ...period }),
        };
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
