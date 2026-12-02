import * as fs from "node:fs";
import * as readline from "node:readline";

const SUPABASE_URL = process.env["SUPABASE_URL"] ?? "";
const SUPABASE_SERVICE_ROLE_KEY = process.env["SUPABASE_SERVICE_ROLE_KEY"] ?? "";

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY");
  process.exit(1);
}

const csvFile = process.argv[2] ?? "";
if (!csvFile || !fs.existsSync(csvFile)) {
  console.error(`CSV file not found: ${csvFile}`);
  process.exit(1);
}

const restUrl = `${SUPABASE_URL}/rest/v1/daily_bars`;
const BATCH_SIZE = 5000;

async function uploadBatch(header: string, rows: string[], retries = 3): Promise<void> {
  const body = `${header}\n${rows.join("\n")}\n`;
  for (let attempt = 1; attempt <= retries; attempt++) {
    try {
      const response = await fetch(restUrl, {
        method: "POST",
        headers: {
          apikey: SUPABASE_SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
          "Content-Type": "text/csv",
          Prefer: "resolution=merge-duplicates,return=minimal",
        },
        body,
      });

      if (response.ok) return;

      const errorText = await response.text();
      if (attempt === retries) {
        throw new Error(`HTTP ${response.status}: ${errorText}`);
      }
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    } catch (err) {
      if (attempt === retries) throw err;
      await new Promise((r) => setTimeout(r, 1000 * attempt));
    }
  }
}

async function main(): Promise<void> {
  console.log(`Starting restore from: ${csvFile}`);
  const startTime = Date.now();

  const fileStream = fs.createReadStream(csvFile);
  const rl = readline.createInterface({
    input: fileStream,
    crlfDelay: Infinity,
  });

  let header = "";
  let batch: string[] = [];
  let totalUploaded = 0;

  for await (const line of rl) {
    const trimmed = line.trim();
    if (!trimmed) continue;
    if (!header) {
      header = trimmed;
      continue;
    }

    batch.push(trimmed);

    if (batch.length >= BATCH_SIZE) {
      await uploadBatch(header, batch);
      totalUploaded += batch.length;
      const elapsedSec = ((Date.now() - startTime) / 1000).toFixed(0);
      console.log(`Uploaded ${totalUploaded.toLocaleString()} bars (${elapsedSec}s elapsed)...`);
      batch = [];
    }
  }

  if (batch.length > 0) {
    await uploadBatch(header, batch);
    totalUploaded += batch.length;
  }

  const durationMin = ((Date.now() - startTime) / 60000).toFixed(1);
  console.log(`Successfully restored ${totalUploaded.toLocaleString()} bars in ${durationMin} minutes!`);
}

main().catch((err) => {
  console.error("Restore failed:", err);
  process.exit(1);
});
