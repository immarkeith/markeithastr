import { SportsResearchStore } from "../src/sports-research/supabase-store";
import { storageCapacity } from "../src/sports-research/storage";

function values(name: string): string[] {
  return process.argv.flatMap((item, index) => {
    const value = process.argv[index + 1];
    if (item !== `--${name}`) return [];
    if (!value || value.startsWith("--")) throw new Error(`Missing value for --${name}`);
    return [value];
  });
}

async function main() {
  const store = new SportsResearchStore();
  const command = process.argv[2] ?? "report";
  if (command === "report") {
    const report = await store.report();
    // Operator supplied ceiling; report and pause only, never automatic deletion.
    const budget = Number(values("budget-bytes")[0] ?? "500000000");
    console.log(JSON.stringify({ ...report, budget_bytes: budget, ...storageCapacity(report.database_bytes, budget) }, null, 2));
  } else if (command === "verify") {
    console.log(JSON.stringify(await store.verify(), null, 2));
  } else if (command === "cleanup") {
    const selected = values("category")[0];
    const reason = values("reason")[0];
    if (!selected || !reason) throw new Error("Cleanup requires --category, --key and --reason; default is preview only");
    console.log(JSON.stringify(await store.cleanup(selected, values("key"), reason, values("confirm")[0]), null, 2));
  } else throw new Error("Use report, verify, or cleanup");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : "Sports storage command failed");
  process.exitCode = 1;
});