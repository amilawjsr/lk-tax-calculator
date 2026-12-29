import type { Dict } from "@/lib/i18n";
import type { Profile } from "@/lib/profile";
import type { SalaryBreakdown } from "@/lib/tax-engine";
import { aheadView } from "./views/ahead";
import { moneyView } from "./views/money";
import { payView } from "./views/pay";
import type { StageId, StageView, Tuning } from "./views/shared";
import { worldView } from "./views/world";

export * from "./views/shared";

const VIEWS = [moneyView, aheadView, payView, worldView];

/** The words, controls and picture of one view. Each file in views/ knows its own. */
export function buildStage(id: StageId, p: Profile, b: SalaryBreakdown, t: Tuning, today: Date | null, d: Dict): StageView {
  for (const view of VIEWS) {
    const found = view(id, { p, b, t, today, d });
    if (found) return found;
  }
  throw new Error(`no view called ${id}`);
}
