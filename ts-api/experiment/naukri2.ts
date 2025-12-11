import { chromium, Page } from "playwright";
import * as fs from "fs";
import * as path from "path";
import { buildNaukriUrls } from "../src/apis/naukri_utils";

// 1) ALL SEARCH URLS YOU WANT TO VISIT (FILL THESE)
const SEARCH_URLS: string[] = buildNaukriUrls();

// 2) API pattern to capture (adjust from DevTools)
const TARGET_API_SUBSTRING = "/jobapi/v3/search";

// Base output directory
const OUTPUT_DIR = path.join("data", "output");

// Globals used by the response listener
let currentOutputFile: string | null = null;
let currentSearchLabel: string | null = null;

// Helper: append one line of NDJSON to the current file
function appendRecord(record: unknown, filePath: string) {
  return new Promise<void>((resolve, reject) => {
    const line = JSON.stringify(record) + "\n";
    fs.appendFile(filePath, line, (err) => {
      if (err) return reject(err);
      resolve();
    });
  });
}

// Try to click "Next" on Naukri search result pages.
// You WILL probably need to tweak selectors after inspecting the DOM.
async function goToNextPage(page: Page): Promise<boolean> {
  // Example selectors – adjust to real Naukri markup
  const nextButton = page.locator(
    'a[title="Next"], a[aria-label="Next"], a[href*="page="]:has-text("Next")'
  );

  if (
    !(await nextButton
      .first()
      .isVisible()
      .catch(() => false))
  ) {
    console.log("   ❌ No next button visible – assuming last page.");
    return false;
  }

  console.log("   👉 Clicking Next...");
  await Promise.all([
    page.waitForLoadState("networkidle"),
    nextButton.first().click(),
  ]);

  return true;
}

// Core loop: open a search URL, paginate every 10s until last page
async function runSearchWithPagination(
  page: Page,
  searchUrl: string,
  label: string,
  outputFile: string
) {
  currentOutputFile = outputFile;
  currentSearchLabel = label;

  // Optional: clear file for this run
  fs.mkdirSync(path.dirname(outputFile), { recursive: true });
  fs.writeFileSync(outputFile, "", "utf-8");

  console.log(`\n===== [${label}] Starting search =====`);
  console.log(`URL: ${searchUrl}`);
  console.log(`Output file: ${outputFile}`);

  await page.goto(searchUrl, { waitUntil: "networkidle" });

  let pageIndex = 1;
  while (true) {
    console.log(
      `   [${label}] On page ${pageIndex} – waiting 10 seconds for API calls...`
    );
    // Give time for search API calls to fire and be captured.
    await page.waitForTimeout(10_000);

    const hasNext = await goToNextPage(page);
    if (!hasNext) {
      console.log(`   [${label}] Reached last page.`);
      break;
    }

    pageIndex += 1;
  }

  console.log(`===== [${label}] Finished pagination =====`);
}

async function main() {
  // Ensure base output dir exists
  fs.mkdirSync(OUTPUT_DIR, { recursive: true });

  console.log("Launching browser...");
  const browser = await chromium.launch({
    headless: false, // we want to see and use the browser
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

  // Global response tap – uses currentOutputFile & currentSearchLabel
  page.on("response", async (response) => {
    try {
      const url = response.url();

      if (!url.includes(TARGET_API_SUBSTRING)) {
        return; // not our target API
      }

      if (!currentOutputFile) {
        // We haven't started any search run yet
        return;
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
        searchLabel: currentSearchLabel,
        data,
      };

      await appendRecord(record, currentOutputFile);
      console.log("[CAPTURED]", method, status, url);
    } catch (err) {
      console.error("[ERROR processing response]", err);
    }
  });

  console.log("Opening Naukri home page...");
  await page.goto("https://www.naukri.com/", {
    waitUntil: "networkidle",
  });

  console.log("✅ Browser is ready.");
  console.log("👉 Please log in to Naukri in the opened browser window.");
  console.log(
    "👉 After you are logged in, come back to this terminal and press ENTER to start automation."
  );

  // Wait for user confirmation after login
  await new Promise<void>((resolve) => {
    process.stdin.resume();
    process.stdin.once("data", () => resolve());
  });

  // Now loop over all search URLs
  for (let i = 0; i < SEARCH_URLS.length; i++) {
    const searchUrl = SEARCH_URLS[i];
    const label = `search_${i + 1}`;
    const outputFile = path.join(OUTPUT_DIR, `naukri_jobs_${i + 1}.ndjson`);

    await runSearchWithPagination(page, searchUrl, label, outputFile);
  }

  console.log("\n🎉 All searches processed. You can close the browser now.");
  console.log("Files generated per search URL in:", OUTPUT_DIR);

  // Optionally keep the browser open, or close it:
  // await browser.close();
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
