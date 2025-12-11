import { chromium, Page } from "playwright";
import * as fs from "fs";
import * as path from "path";

type ShineJob = {
  title: string;
  company: string;
  location: string;
  experience: string;
  salary: string;
  jobUrl: string;
};

type ShineSearchConfig = {
  label: string; // e.g. "pune_uiux"
  slug: string; // e.g. "ui-ux-designer-jobs-in-pune"
  query: string; // e.g. "ui ux designer"
  locationParam: string; // e.g. "pune"
  maxPages?: number; // optional hard cap
};

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/**
 * Build Shine search URL.
 *
 * Page 1:
 *   https://www.shine.com/job-search/<slug>?loc=<loc>&q=<query>
 * Page 2+:
 *   https://www.shine.com/job-search/<slug>-2?loc=<loc>&q=<query>
 *   https://www.shine.com/job-search/<slug>-3?loc=<loc>&q=<query>
 * etc.
 */
function buildShineSearchUrl(
  cfg: ShineSearchConfig,
  pageNumber: number
): string {
  const baseSlug =
    pageNumber <= 1 ? cfg.slug : `${cfg.slug}-${pageNumber.toString()}`;
  const base = `https://www.shine.com/job-search/${baseSlug}`;
  const params = new URLSearchParams({
    location: cfg.locationParam,
    q: cfg.query,
  });
  return `${base}?${params.toString()}`;
}

/**
 * Optional small human-like scrolling.
 */
async function humanScrollAndMove(page: Page) {
  try {
    const viewport = page.viewportSize() || { width: 1366, height: 768 };
    for (let i = 0; i < 3; i++) {
      const randX = 50 + Math.floor(Math.random() * (viewport.width - 100));
      const randY = 100 + Math.floor(Math.random() * (viewport.height - 200));

      await page.mouse.move(randX, randY, { steps: 15 });
      await page.waitForTimeout(400 + Math.random() * 400);

      await page.mouse.wheel(0, viewport.height * 0.6);
      await page.waitForTimeout(600 + Math.random() * 600);
    }

    await page.waitForTimeout(1500 + Math.random() * 1500);
  } catch (err) {
    console.error("[WARN] humanScrollAndMove failed:", err);
  }
}

/**
 * Try to read "988 Ui Ux Designer Jobs in Pune" from H1 to get total jobs.
 */
async function getTotalJobsFromHeading(page: Page): Promise<number | null> {
  try {
    const heading = (await page.locator("h1").first().textContent())?.trim();
    if (!heading) return null;

    const match = heading.match(/(\d+)\s+.*Jobs/i);
    if (!match) return null;

    const total = parseInt(match[1], 10);
    return Number.isNaN(total) ? null : total;
  } catch {
    return null;
  }
}

/**
 * Scrape all job cards on the current Shine search page.
 * NOTE: You may need to tweak selectors based on what you see in DevTools.
 */
async function scrapeJobsOnCurrentPage(page: Page): Promise<ShineJob[]> {
  const jobs: ShineJob[] = [];

  // First try: a generic job card selector. Adjust if needed.
  // You can inspect DOM and change this to the correct class/data-test-id.
  const cards = page
    .locator(
      'div[class*="jobCard"], div[class*="JobCard"], div:has-text("Apply")'
    )
    .filter({
      has: page.locator("h3, h2, h4"),
    });

  const count = await cards.count();
  console.log(`   🔎 Found ~${count} potential job cards on page.`);

  for (let i = 0; i < count; i++) {
    const card = cards.nth(i);

    // Job title + link
    const titleEl = card.locator("h3 a, h2 a, h4 a").first();
    const title = (await titleEl.textContent().catch(() => null))?.trim() || "";

    let href = await titleEl.getAttribute("href").catch(() => null);

    if (!title || !href) {
      // Fallback: any job link under the card
      const linkEl = card.locator('a[href*="/jobs/"]').first();
      href = await linkEl.getAttribute("href").catch(() => null);
    }

    if (!href) continue;

    const jobUrl = href.startsWith("http")
      ? href
      : new URL(href, "https://www.shine.com").toString();

    // Company name (often directly after the title)
    const company =
      (
        await card
          .locator('a[href*="/company/"], div, span')
          .nth(1)
          .textContent()
          .catch(() => null)
      )?.trim() || "";

    // Experience, salary, location are usually near icons
    const textBlock = (
      await card
        .locator("span, div")
        .allTextContents()
        .catch(() => [])
    )
      .map((t) => t.trim())
      .filter(Boolean);

    const joined = textBlock.join(" | ").toLowerCase();

    const experience =
      textBlock.find((t) => t.toLowerCase().includes("yrs")) || "";

    const salary =
      textBlock.find(
        (t) =>
          t.toLowerCase().includes("lpa") ||
          t.toLowerCase().includes("salary") ||
          t.match(/₹/i)
      ) || "";

    const location =
      textBlock.find(
        (t) =>
          t.toLowerCase().includes("pune") ||
          t.toLowerCase().includes("mumbai") ||
          t.toLowerCase().includes("bangalore") ||
          t.toLowerCase().includes("hyderabad")
      ) || "";

    jobs.push({
      title,
      company,
      location,
      experience,
      salary,
      jobUrl,
    });
  }

  console.log(`   ✅ Parsed ${jobs.length} job entries from this page.`);
  return jobs;
}

/**
 * Run one Shine search with pagination.
 */
async function runShineSearch(page: Page, cfg: ShineSearchConfig) {
  const label = cfg.label;
  const OUTPUT_FILE = path.join("data", "output", `shine_${label}.ndjson`);
  fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });

  const appendJob = (job: ShineJob) => {
    const line = JSON.stringify({ source: "shine", label, ...job }) + "\n";
    fs.appendFileSync(OUTPUT_FILE, line);
  };

  console.log(
    `\n==============================\n[${label}] Shine search: "${cfg.query}" @ "${cfg.locationParam}"\n==============================`
  );

  // -------- Page 1 --------
  const page1Url = buildShineSearchUrl(cfg, 1);
  console.log(`\n[${label}] Page 1 URL: ${page1Url}`);

  await page.goto(page1Url, { waitUntil: "networkidle" });
  await sleep(2000);
  await humanScrollAndMove(page);

  const jobsPage1 = await scrapeJobsOnCurrentPage(page);
  jobsPage1.forEach(appendJob);

  if (jobsPage1.length === 0) {
    console.log(
      `[${label}] No jobs found on page 1 – maybe selectors need tweaking. Stopping.`
    );
    return;
  }

  // Estimate total pages:
  const totalJobs = await getTotalJobsFromHeading(page);
  const perPage = jobsPage1.length;
  let totalPagesFromSite =
    totalJobs && perPage > 0 ? Math.ceil(totalJobs / perPage) : null;

  console.log(
    `[${label}] totalJobsFromHeading=${totalJobs}, perPage=${perPage}, totalPagesFromSite=${totalPagesFromSite}`
  );

  let totalPages: number;
  if (cfg.maxPages && totalPagesFromSite) {
    totalPages = Math.min(cfg.maxPages, totalPagesFromSite);
  } else if (cfg.maxPages) {
    totalPages = cfg.maxPages;
  } else if (totalPagesFromSite) {
    totalPages = totalPagesFromSite;
  } else {
    totalPages = 5; // default if everything fails
  }

  console.log(`[${label}] Will fetch up to ${totalPages} pages.`);

  // -------- Page 2..N --------
  for (let pageNumber = 2; pageNumber <= totalPages; pageNumber++) {
    const url = buildShineSearchUrl(cfg, pageNumber);
    console.log(`\n[${label}] Page ${pageNumber}/${totalPages}: ${url}`);

    try {
      await page.goto(url, { waitUntil: "networkidle" });
      await sleep(2000);
      await humanScrollAndMove(page);

      const jobs = await scrapeJobsOnCurrentPage(page);
      jobs.forEach(appendJob);

      if (jobs.length === 0) {
        console.log(
          `[${label}] Page ${pageNumber} returned 0 jobs – assuming end of results.`
        );
        break;
      }

      console.log(`[${label}] Sleeping 8s before next page to be polite...`);
      await sleep(8000);
    } catch (err) {
      console.error(`[${label}] Error while scraping page ${pageNumber}:`, err);
      break;
    }
  }

  console.log(`[${label}] ✅ Completed Shine search.`);
}

/**
 * Configure the Shine searches you want to run.
 * You can add more configs easily.
 */
function getShineSearchConfigs(): ShineSearchConfig[] {
  return [
    {
      label: "pune_uiux",
      slug: "ui-ux",
      query: "ui ux",
      locationParam: "249",
      maxPages: 15,
    },
  ];
}

/**
 * main() – launch Playwright & run Shine scrapers.
 */
async function main() {
  try {
    console.log("🚀 Launching Playwright browser...");
    const browser = await chromium.launch({
      headless: false,
      slowMo: 50,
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

    // Optional: load Shine home once
    console.log("\n📍 Opening Shine home...");
    try {
      await page.goto("https://www.shine.com", { waitUntil: "networkidle" });
      console.log("✅ Shine home loaded.");
      await sleep(4000);
    } catch (err) {
      console.error("⚠️ Could not load Shine home, continuing:", err);
    }

    const configs = getShineSearchConfigs();
    for (let i = 0; i < configs.length; i++) {
      const cfg = configs[i];
      console.log(
        `\n🔄 Starting search ${i + 1}/${configs.length}: [${cfg.label}]`
      );
      await runShineSearch(page, cfg);
      console.log(`\n[${cfg.label}] Sleeping 20s before next city/search...`);
      await sleep(20000);
    }

    console.log("\n🧹 Closing browser...");
    await browser.close();
    console.log("🎉 Done. Check data/output/ for shine_*.ndjson");
  } catch (err) {
    console.error("💥 Fatal error in main():", err);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("💥 Unhandled error in main():", err);
  process.exit(1);
});
