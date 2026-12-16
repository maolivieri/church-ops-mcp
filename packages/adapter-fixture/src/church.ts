import type {
  Assignment,
  AttendanceRecord,
  Ministry,
  Month,
  Service,
  Unavailability,
  Volunteer,
} from "@church-ops-mcp/core";
import { addMonths, sundaysOf } from "./calendar.ts";
import { pick, rng } from "./random.ts";

/**
 * A fictitious worship ministry. Names are first names of characters from The
 * Office, used as obviously fictitious people; nothing else from the series.
 * Real church data lives only in church-ops' database, never here.
 */
export const WORSHIP: Ministry = {
  id: "worship",
  name: "Louvor",
  roles: [
    { id: "vocals", name: "Vocal", needed: 2 },
    { id: "acoustic", name: "Violão", needed: 1 },
    { id: "keys", name: "Teclado", needed: 1 },
    { id: "electric", name: "Guitarra", needed: 1 },
    { id: "bass", name: "Baixo", needed: 1 },
    { id: "drums", name: "Bateria", needed: 1 },
  ],
  monthlyLimit: 2,
  allowedCombos: [
    ["vocals", "acoustic"],
    ["vocals", "keys"],
  ],
};

const PEOPLE: [string, string[], number?][] = [
  ["Andy", ["vocals", "acoustic"]],
  ["Angela", ["vocals"]],
  ["Clark", ["drums"]],
  ["Creed", ["electric"]],
  ["Darryl", ["bass", "electric", "keys"], 3],
  ["Dwight", ["drums"]],
  ["Erin", ["vocals"]],
  ["Gabe", ["bass"]],
  ["Holly", ["vocals", "acoustic"]],
  ["Jim", ["acoustic", "electric"]],
  ["Kelly", ["vocals"]],
  ["Kevin", ["drums"], 3],
  ["Meredith", ["vocals"]],
  ["Michael", ["vocals"]],
  ["Nellie", ["keys"]],
  ["Oscar", ["keys"]],
  ["Pam", ["vocals", "keys"], 1],
  ["Phyllis", ["vocals"]],
  ["Ryan", ["electric"]],
  ["Stanley", ["bass"]],
  ["Toby", ["bass", "acoustic"]],
];

export const VOLUNTEERS: Volunteer[] = PEOPLE.map(([name, roleIds, monthlyLimit]) => ({
  id: name.toLowerCase(),
  name,
  roleIds,
  ...(monthlyLimit === undefined ? {} : { monthlyLimit }),
}));

/** The Sunday evening service, where the full band plays. */
export function servicesOf(month: Month): Service[] {
  return sundaysOf(month).map((date) => ({ id: date, title: "Culto de domingo", date, time: "19:00" }));
}

export interface FixtureOptions {
  seed?: number;
  /** The month to plan; earlier months become history. */
  month?: Month;
  historyMonths?: number;
  /**
   * Also schedule the planned month by hand, leaving a few seats open (bass at
   * the first service, drums at the last). Off by default: the planned month
   * starts empty.
   */
  scheduledMonth?: boolean;
}

export interface FixtureData {
  ministry: Ministry;
  volunteers: Volunteer[];
  /** Services of the history months and of the planned month. */
  services: Service[];
  unavailability: Unavailability[];
  /** Past assignments; the planned month is empty unless `scheduledMonth` is set. */
  assignments: Assignment[];
  attendance: AttendanceRecord[];
  month: Month;
  historyMonths: Month[];
}

export const DEFAULT_SEED = 2027;
export const DEFAULT_MONTH: Month = "2027-01";

/**
 * Generates the whole fixture from a seed. History is scheduled the way a busy
 * leader would — by hand, with habits: Jim and Pam end up together often, and
 * some people are used far more than others — so the analyses have something
 * to find and the optimizer something to fix.
 */
export function generate(options: FixtureOptions = {}): FixtureData {
  const seed = options.seed ?? DEFAULT_SEED;
  const month = options.month ?? DEFAULT_MONTH;
  const historyMonths = Array.from({ length: options.historyMonths ?? 3 }, (_, i) =>
    addMonths(month, i - (options.historyMonths ?? 3)),
  );
  const random = rng(seed);

  const services = [...historyMonths, month].flatMap(servicesOf);
  const unavailability: Unavailability[] = [];
  for (const m of [...historyMonths, month]) {
    const sundays = sundaysOf(m);
    for (const v of VOLUNTEERS) {
      const away = random() < 0.5 ? 0 : random() < 0.7 ? 1 : 2;
      const days = new Set<string>();
      for (let i = 0; i < away; i++) days.add(pick(random, sundays));
      for (const date of [...days].sort()) unavailability.push({ volunteerId: v.id, date, note: "viagem" });
    }
  }

  const assignments: Assignment[] = [];
  const attendance: AttendanceRecord[] = [];
  // The leader's favourites: picked first whenever they can play.
  const favourites = new Set(["jim", "pam", "dwight", "michael"]);
  for (const service of services.filter((s) => historyMonths.some((m) => s.date.startsWith(m)))) {
    const away = new Set(unavailability.filter((u) => u.date === service.date).map((u) => u.volunteerId));
    const here = new Set<string>();
    for (const role of WORSHIP.roles) {
      for (let i = 0; i < role.needed; i++) {
        const options = VOLUNTEERS.filter((v) => v.roleIds.includes(role.id) && !away.has(v.id) && !here.has(v.id));
        if (options.length === 0) continue;
        // Jim on guitar pulls Pam onto keys or vocals.
        const pamFits = here.has("jim") && options.some((v) => v.id === "pam");
        const favs = options.filter((v) => favourites.has(v.id));
        const chosen = pamFits && random() < 0.8
          ? options.find((v) => v.id === "pam")!
          : favs.length > 0 && random() < 0.6
            ? pick(random, favs)
            : pick(random, options);
        here.add(chosen.id);
        assignments.push({ serviceId: service.id, roleId: role.id, volunteerId: chosen.id });
      }
    }
    for (const volunteerId of [...here].sort()) {
      attendance.push({ serviceId: service.id, volunteerId, status: random() < 0.92 ? "present" : "absent" });
    }
  }

  if (options.scheduledMonth) {
    // Deterministic and random-free, so the history above is unchanged.
    const planned = services.filter((s) => s.date.startsWith(month));
    planned.forEach((service, index) => {
      const away = new Set(unavailability.filter((u) => u.date === service.date).map((u) => u.volunteerId));
      const here = new Set<string>();
      const leftOpen = index === 0 ? "bass" : index === planned.length - 1 ? "drums" : undefined;
      for (const role of WORSHIP.roles) {
        if (role.id === leftOpen) continue;
        for (let i = 0; i < role.needed; i++) {
          const person = VOLUNTEERS.find((v) => v.roleIds.includes(role.id) && !away.has(v.id) && !here.has(v.id));
          if (!person) continue;
          here.add(person.id);
          assignments.push({ serviceId: service.id, roleId: role.id, volunteerId: person.id });
        }
      }
    });
  }

  return { ministry: WORSHIP, volunteers: VOLUNTEERS, services, unavailability, assignments, attendance, month, historyMonths };
}
