import { chromium, Page } from "playwright";
import * as fs from "fs";
import * as path from "path";
import {
  buildNaukriUrls,
  buildPageUrl,
  makeFileName,
  sleep,
} from "./naukri_utils";

const TARGET_API_SUBSTRING = "/jobapi/v3/search";
const OUTPUT_DIR = path.join("data", "output");

let processedPages = 0;

let SEARCH_URLS: string[] = [];

async function humanScrollAndMove(page: Page) {
  try {
    const viewport = page.viewportSize() || { width: 1366, height: 768 };
    console.log(
      `[DEBUG] Starting human scroll, viewport: ${viewport.width}x${viewport.height}`
    );

    // A few gentle scroll + mouse wiggles
    for (let i = 0; i < 5; i++) {
      const randX = 50 + Math.floor(Math.random() * (viewport.width - 100));
      const randY = 100 + Math.floor(Math.random() * (viewport.height - 200));

      console.log(
        `[DEBUG] Move ${i + 1}/5: Moving mouse to (${randX}, ${randY})`
      );
      await page.mouse.move(randX, randY, { steps: 15 });
      await page.waitForTimeout(500 + Math.random() * 500);

      console.log(`[DEBUG] Scrolling down...`);
      await page.mouse.wheel(0, viewport.height * 0.6);
      await page.waitForTimeout(800 + Math.random() * 700);
    }

    // Pause at the "bottom" a bit
    console.log(`[DEBUG] Final pause at bottom...`);
    await page.waitForTimeout(2000 + Math.random() * 2000);
    console.log(`[DEBUG] Human scroll completed`);
  } catch (error) {
    console.error(`[ERROR] Failed during human scroll:`, error);
    throw error;
  }
}

async function checkData(response: any) {
  const url = response.url();

  if (!url.includes(TARGET_API_SUBSTRING)) {
    return; // not our target API
  }

  const status = response.status();
  const req = response.request();
  const method = req.method();

  const headers = response.headers();
  const contentType = headers["content-type"] || headers["Content-Type"] || "";

  // Only handle JSON responses
  if (!contentType.includes("application/json")) {
    return;
  }

  const data = await response.json().catch(() => null);
  if (!data) return;
  return { url, status, method, data };
}

type firstPageResponse = {
  noOfJobs?: number;
  noOfJobsOnPage?: number;
  data?: any;
};
async function processFirstPage(page: Page, baseUrl: string) {
  return new Promise<firstPageResponse>(async (resolve, reject) => {
    try {
      const page1Url = buildPageUrl(baseUrl, 1);
      console.log("SLEEPING 2 Seconds First");
      await sleep(2000);

      console.log(`Opening first page: ${page1Url}`);

      page.on("response", async (response) => {
        try {
          const result = await checkData(response);
          if (!result) return;

          const { url, status, method, data } = result;
          const firstData = data;
          if (!firstData) {
            throw new Error("No data received for page 1");
          }

          const noOfJobs: number =
            firstData.noOfJobs ?? firstData.noOfJobsOnPage ?? 0;
          console.log(
            `[CAPTURED] First page API response: ${method} ${status} ${url}`
          );
          resolve({
            noOfJobs: noOfJobs,
            noOfJobsOnPage: firstData.noOfJobsOnPage,
            data: firstData,
          });
        } catch (err) {
          console.error("[ERROR processing response]", err);
          return;
        }
      });

      try {
        await page.goto(page1Url, { waitUntil: "networkidle" });
        console.log(`Page 1 loaded successfully`);
      } catch (gotoError) {
        console.error(
          `[ERROR] Failed to navigate to page 1 (${page1Url}):`,
          gotoError
        );
        reject(gotoError);
      }
    } catch (error) {
      console.error("[ERROR in processFirstPage]", error);
      reject(error);
    }
  });
}

async function processRemainingPages(
  totalPages: number,
  page: Page,
  baseUrl: string,
  label: string
) {
  return new Promise<void>(async (resolve, reject) => {
    try {
      for (let pageNumber = 2; pageNumber <= totalPages; pageNumber++) {
        const pageUrl = buildPageUrl(baseUrl, pageNumber);

        console.log("Sleeping 15 seconds first");
        await sleep(15000);

        console.log(`[${label}] Opening page ${pageNumber}: ${pageUrl}`);

        page.on("response", async (response) => {
          try {
            const result = await checkData(response);
            if (!result) return;

            const { url, status, method, data } = result;
            console.log(
              `[CAPTURED] page-${pageNumber} API response: ${method} ${status} ${url}`
            );

            await savePageData(data, pageUrl, label);
            console.log(
              `[${label}] Starting human-like scrolling for page ${pageNumber}...`
            );
            console.log(
              `[${label}] Human scroll completed for page ${pageNumber}`
            );
          } catch (error) {
            console.log(
              `[ERROR] processing response for page ${pageNumber}:`,
              error
            );
            return;
          }
        });

        try {
          await page.goto(pageUrl, { waitUntil: "networkidle" });
          console.log(`[${label}] Page ${pageNumber} loaded successfully`);
          await humanScrollAndMove(page);
        } catch (gotoError) {
          console.error(
            `[ERROR] Failed to navigate to page ${pageNumber} (${pageUrl}):`,
            gotoError
          );
          throw gotoError;
        }
      }

      resolve();
    } catch (error) {
      console.error("[ERROR in processRemainingPages]", error);
      reject(error);
    }
  });
}

// Run one search (for one city URL): detect total pages, then loop
async function runSearchForBaseUrl(page: Page, baseUrl: string, label: string) {
  try {
    console.log(`\n===== [${label}] Base URL: ${baseUrl} =====`);

    // Ensure output directory exists
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });

    const {
      noOfJobs,
      noOfJobsOnPage,
      data: firstData,
    } = await processFirstPage(page, baseUrl);

    const jobsPerPage = noOfJobsOnPage || 20;
    const totalPages = Math.max(1, Math.ceil((noOfJobs ?? 21) / jobsPerPage));

    console.log(
      `[${label}] noOfJobs=${noOfJobs}, jobsPerPage=${jobsPerPage}, totalPages=${totalPages}`
    );

    // Save page 1
    await savePageData(firstData, buildPageUrl(baseUrl, 1), label);

    // Scroll like a human
    console.log(`[${label}] Starting human-like scrolling...`);
    await humanScrollAndMove(page);
    console.log(`[${label}] Human scroll completed`);

    // 2. Subsequent pages
    await sleep(5000);
    await processRemainingPages(totalPages, page, baseUrl, label);
  } catch (error) {
    console.error(`[ERROR] Failed during search for ${label}:`, error);
    throw error;
  }
}

// Save one page’s API data into its own JSON file
async function savePageData(data: any, pageUrl: string, label: string) {
  const fileName = makeFileName(pageUrl);
  const filePath = path.join(OUTPUT_DIR, fileName);

  const record = {
    label,
    pageUrl,
    capturedAt: new Date().toISOString(),
    noOfJobs: data.noOfJobs,
    jobDetails: data.jobDetails,
    raw: data, // keep full raw response if you want
  };

  try {
    fs.writeFileSync(filePath, JSON.stringify(record, null, 2), "utf-8");
    console.log(`   ✓ File written successfully: ${filePath}`);
  } catch (writeError) {
    console.error(`[ERROR] Failed to write file ${filePath}:`, writeError);
    throw writeError;
  }

  processedPages += 1;
  if (processedPages % 10 === 0) {
    console.log(`   🚦 Processed pages so far: ${processedPages}`);
    console.log(`   💤 Sleeping for 60 seconds to avoid rate limiting...`);
    await sleep(60000);
    console.log(`   ✓ Sleep completed, resuming...`);
  }
  console.log(
    `   💾 Saved ${fileName} (jobsOnPage=${data.jobDetails?.length ?? 0})`
  );
}

async function startNaukriSearch(page: any) {
  // Step 3: Build search URLs
  console.log("\n🔗 Step 3: Building search URLs...");
  try {
    SEARCH_URLS = buildNaukriUrls();
    console.log("[✓] URLs built successfully");
    console.log("Naukri URLs to visit:", SEARCH_URLS);
  } catch (error) {
    console.error("[ERROR] Failed to build URLs:", error);
    throw error;
  }

  // Step 4: Process each URL
  console.log("\n🔄 Step 4: Processing search URLs...");
  for (let i = 0; i < SEARCH_URLS.length; i++) {
    const baseUrl = SEARCH_URLS[i];
    const label = `search_${i + 1}`;
    console.log(`\n[${i + 1}/${SEARCH_URLS.length}] Starting ${label}...`);
    try {
      await runSearchForBaseUrl(page, baseUrl, label);
      await sleep(30000);
    } catch (error) {
      console.error(`[ERROR] Failed to process ${label}:`, error);
      // Continue to next URL instead of crashing
      continue;
    }
  }
}

// --- main ---

async function main() {
  try {
    console.log("🚀 Launching browser...");
    const browser = await chromium.launch({
      headless: false, // visible browser; looks like a normal user
    });
    console.log("[DEBUG] Browser launched successfully");

    const context = await browser.newContext({
      viewport: { width: 1366, height: 768 },
      userAgent:
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36",
      locale: "en-IN",
      extraHTTPHeaders: {
        "Accept-Language": "en-IN,en;q=0.9",
      },
    });
    console.log("[DEBUG] Browser context created");

    const page = await context.newPage();
    console.log("[DEBUG] New page created");

    // Step 1: Launch naukri.com first
    console.log("\n📍 Step 1: Launching naukri.com...");
    try {
      await page.goto("https://www.naukri.com", { waitUntil: "networkidle" });
      console.log("[✓] Successfully loaded naukri.com");
    } catch (error) {
      console.error("[ERROR] Failed to load naukri.com:", error);
      throw error;
    }

    // Step 2: Wait for 5 seconds
    console.log("\n⏳ Step 2: Waiting 5 seconds before building URLs...");
    await sleep(5000);
    console.log("[✓] 5-second wait completed");

    await startNaukriSearch(page);

    console.log(
      "\n🎉 All search URLs processed. Check JSON files in:",
      OUTPUT_DIR
    );
    // You can keep browser open if you want; or close:
    // await browser.close();
  } catch (error) {
    console.error("[ERROR] Fatal error in main():", error);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
