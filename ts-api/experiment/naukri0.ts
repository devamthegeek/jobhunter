import { chromium } from "playwright";
import * as fs from "fs";
import * as path from "path";

const TARGET_API_SUBSTRING = "/jobapi/v3/search"; // example
const OUTPUT_FILE = path.join("data", "output", "naukri_jobs.ndjson");

// Small helper: append one line of NDJSON
function appendRecord(record: unknown) {
  return new Promise<void>((resolve, reject) => {
    const line = JSON.stringify(record) + "\n";
    fs.appendFile(OUTPUT_FILE, line, (err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

async function main() {
  // Ensure output dir exists
  fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });

  console.log("Launching browser...");
  const browser = await chromium.launch({
    headless: false, // you want to SEE and use the browser
  });

  const context = await browser.newContext({
    viewport: { width: 1366, height: 768 },
    userAgent:
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
    locale: "en-IN",
    extraHTTPHeaders: {
      "Accept-Language": "en-IN,en;q=0.9",
    },
  });

  const page = await context.newPage();

  // Listen to ALL responses and filter only the target API
  page.on("response", async (response) => {
    try {
      const url = response.url();

      if (!url.includes(TARGET_API_SUBSTRING)) {
        return; // not our target API
      }

      const status = response.status();
      const req = response.request();
      const method = req.method();

      const headers = response.headers();
      const contentType =
        headers["content-type"] || headers["Content-Type"] || "";

      // Only handle JSON responses
      if (!contentType.includes("application/json")) {
        return;
      }

      const data = await response.json().catch(() => null);
      if (!data) return;

      const record = {
        ts: new Date().toISOString(),
        method,
        status,
        url,
        data,
      };

      await appendRecord(record);
      console.log("[CAPTURED]", method, status, url);
    } catch (err) {
      console.error("[ERROR processing response]", err);
    }
  });

  console.log("Opening Naukri...");
  await page.goto("https://www.naukri.com/", {
    waitUntil: "networkidle",
  });

  console.log("✅ Browser is ready.");
  console.log("👉 Log in to Naukri in the open window as you normally do.");
  console.log("👉 Then do your job searches / open job pages.");
  console.log(
    "📁 Every time the target API is called, its JSON will be appended to:"
  );
  console.log("    ", OUTPUT_FILE);
  console.log(
    "ℹ️ Leave this script running while you browse. Press Ctrl+C to stop when done."
  );
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
