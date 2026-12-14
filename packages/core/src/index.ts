export type * from "./types.ts";
export type { DataSource } from "./ports.ts";
export { type HardRule, RULE_ID, violations, limitOf, isAllowedCombo } from "./rules.ts";
export {
  buildSchedule,
  type ScheduleInput,
  type Proposal,
  type Seat,
  type Step,
  type Gap,
  type LockedProblem,
} from "./optimizer.ts";
