import { callServer } from "@/lib/api";
import { chargeDuePeriods, transferDuePeriods } from "@/lib/period-charge";

/**
 * The work that belongs to a schedule: validate ended weeks, pause unpaid Contracts, charge every
 * Period due and transfer the money that is missing. It handles everything overdue, so a missed,
 * repeated or simultaneous run is safe. The caller must raise an alarm if `failed` is not 0.
 * Nothing calls it yet. Releasing the money would be one more step here.
 */
export async function runScheduledOperations() {
  const counts = { weeks_validated: 0, contracts_paused: 0, charges_paid: 0, charges_refused: 0, transfers: 0, failed: 0 };
  // A step that fails does not stop the next ones.
  const run = async (name: string, step: () => Promise<void>) => {
    try {
      await step();
    } catch (error) {
      counts.failed++;
      console.error("Scheduled operation failed", name, error);
    }
  };
  await run("validate_ended_weeks", async () => {
    const [{ validated, failed }] = await callServer<{ validated: number; failed: number }>("validate_ended_weeks");
    counts.weeks_validated = validated;
    counts.failed += failed;
  });
  await run("pause_unpaid_contracts", async () => {
    // Not a set of rows: this function returns one number.
    counts.contracts_paused = await callServer("pause_unpaid_contracts") as unknown as number;
  });
  await run("charge_due_periods", async () => {
    const { paid, refused, failed } = await chargeDuePeriods();
    counts.charges_paid = paid;
    counts.charges_refused = refused;
    counts.failed += failed;
  });
  await run("transfer_due_periods", async () => {
    const { processed, failed } = await transferDuePeriods();
    counts.transfers = processed;
    counts.failed += failed;
  });
  return counts;
}
