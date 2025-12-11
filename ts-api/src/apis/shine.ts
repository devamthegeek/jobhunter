import { chromium, Page } from "playwright";
import * as fs from "fs";
import * as path from "path";

const OUTPUT_DIR = path.join("data", "output");
const DEBUG_VERBOSE = true;

type ShineJob = {
  title: string;
  company: string;
  location: string;
  experience: string;
  salary: string;
  jobUrl: string;
  postedAt?: string;
  skills?: string[];
  description?: string;
};

type ShineSearchConfig = {
  label: string; // e.g. "pune_uiux"
  slug: string; // e.g. "ui-ux"
  query: string; // e.g. "ui ux"
  locationParam: string; // e.g. "249"
  maxPages?: number;
};

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/**
 * Build Shine search URL.
 *
 * Page 1:
 *   https://www.shine.com/job-search/<slug>?location=<loc>&q=<query>
 * Page 2+:
 *   https://www.shine.com/job-search/<slug>-2?location=<loc>&q=<query>
 *   https://www.shine.com/job-search/<slug>-3?location=<loc>&q=<query>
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
  const url = `${base}?${params.toString()}`;
  if (DEBUG_VERBOSE) {
    console.log(`   [buildShineSearchUrl] page=${pageNumber} -> ${url}`);
  }
  return url;
}

/**
 * Optional small human-like scrolling.
 */
async function humanScrollAndMove(page: Page) {
  try {
    const viewport = page.viewportSize() || { width: 1366, height: 768 };
    console.log("   [humanScrollAndMove] Starting human-like scrolling...");
    for (let i = 0; i < 3; i++) {
      const randX = 50 + Math.floor(Math.random() * (viewport.width - 100));
      const randY = 100 + Math.floor(Math.random() * (viewport.height - 200));

      await page.mouse.move(randX, randY, { steps: 15 });
      await page.waitForTimeout(400 + Math.random() * 400);

      await page.mouse.wheel(0, viewport.height * 0.6);
      await page.waitForTimeout(600 + Math.random() * 600);
    }

    await page.waitForTimeout(1500 + Math.random() * 1500);
    console.log("   [humanScrollAndMove] Done.");
  } catch (err) {
    console.error("[WARN] humanScrollAndMove failed:", err);
  }
}

/**
 * Helper to safely pull trimmed text from a locator.
 */
async function getText(locator: ReturnType<Page["locator"]>): Promise<string> {
  try {
    const text = await locator.textContent();
    return (text || "").trim();
  } catch {
    return "";
  }
}

/**
 * Try to read "988 Ui Ux Designer Jobs in Pune" from H1 to get total jobs.
 */
async function getTotalJobsFromHeading(page: Page): Promise<number | null> {
  try {
    const heading = (await page.locator("h1").first().textContent())?.trim();
    console.log("   [getTotalJobsFromHeading] Heading:", heading);
    if (!heading) return null;

    const match = heading.match(/(\d+)\s+.*Jobs/i);
    if (!match) return null;

    const total = parseInt(match[1], 10);
    return Number.isNaN(total) ? null : total;
  } catch (err) {
    console.log("   [getTotalJobsFromHeading] Failed:", err);
    return null;
  }
}

/**
 * Scrape all job cards on the current Shine search page.
 * Uses DOM structure you shared.
 */
async function scrapeJobsOnCurrentPage(page: Page): Promise<ShineJob[]> {
  console.log("   [scrapeJobsOnCurrentPage] Locating job cards...");
  const jobs: ShineJob[] = [];

  const cards = page.locator("div.jobCardNova_bigCard__W2xn3.jdbigCard");
  const count = await cards.count();
  console.log(`   [scrapeJobsOnCurrentPage] Found ${count} job cards.`);

  for (let i = 0; i < count; i++) {
    const card = cards.nth(i);
    console.log(`   [scrapeJobsOnCurrentPage] Parsing card #${i + 1}/${count}`);

    // Title + link
    const titleEl = card
      .locator("h3.jobCardNova_bigCardTopTitleHeading__Rj2sC a")
      .first();
    const title = (await titleEl.textContent().catch(() => null))?.trim() || "";

    let href = await titleEl.getAttribute("href").catch(() => null);
    if (!href) {
      // Fallback: any job link under the card
      const linkEl = card.locator('a[href*="/jobs/"]').first();
      href = await linkEl.getAttribute("href").catch(() => null);
    }
    if (!href) {
      console.log("      [job] Skipping card (no href).");
      continue;
    }

    const jobUrl = href.startsWith("http")
      ? href
      : new URL(href, "https://www.shine.com").toString();

    // Company
    const company =
      (
        await card
          .locator(
            "span.jdTruncationCompany, span.jobCardNova_bigCardTopTitleName__M_W_m"
          )
          .first()
          .textContent()
          .catch(() => null)
      )?.trim() || "";

    // Posted date
    const postedAt =
      (
        await card
          .locator("span.jobCardNova_postedData__LTERc")
          .first()
          .textContent()
          .catch(() => null)
      )?.trim() || "";

    // Experience
    const experience = await getText(
      card.locator("span.jobCardNova_bigCardCenterListExp__KTSEc").first()
    );

    // Location
    const location = await getText(
      card.locator("div.jobCardNova_bigCardCenterListLoc__usiPB span").first()
    );

    // Skills
    let skills: string[] = [];
    try {
      const skillTexts = await card
        .locator("ul.jobCardNova_skillsLists__7YifX li")
        .allTextContents();
      skills = skillTexts.map((t) => t.trim()).filter(Boolean);
    } catch {
      skills = [];
    }

    // Description
    const description = await getText(
      card.locator("div.jobCardNova_jobDescriptionContent__Z2ODx").first()
    );

    const salary = ""; // no salary on card snippet you shared

    const job: ShineJob = {
      title,
      company,
      location,
      experience,
      salary,
      jobUrl,
      postedAt,
      skills,
      description,
    };

    if (DEBUG_VERBOSE) {
      console.log("      [job] Parsed:", {
        title: job.title,
        company: job.company,
        location: job.location,
        experience: job.experience,
        postedAt: job.postedAt,
        skillsCount: job.skills?.length ?? 0,
      });
    }

    jobs.push(job);
  }

  console.log(`   [scrapeJobsOnCurrentPage] ✅ Parsed ${jobs.length} jobs.`);
  return jobs;
}

/**
 * Make file name for a Shine page.
 */
function makeShineFileName(label: string, pageNumber: number): string {
  return `shine_${label}_page_${pageNumber}.json`;
}

/**
 * Save one Shine page's data into its own JSON file
 * (similar style to your Naukri savePageData)
 */
async function saveShinePageData(params: {
  label: string;
  pageUrl: string;
  pageNumber: number;
  jobs: ShineJob[];
  totalJobsHeading: number | null;
  pageHtml: string;
}) {
  const { label, pageUrl, pageNumber, jobs, totalJobsHeading, pageHtml } =
    params;

  const datePart = new Date().toISOString().split("T")[0];
  const dirPath = path.join(OUTPUT_DIR, datePart, "shine");
  fs.mkdirSync(dirPath, { recursive: true });

  const fileName = makeShineFileName(label, pageNumber);
  const filePath = path.join(dirPath, fileName);

  const record = {
    source: "shine",
    label,
    pageUrl,
    pageNumber,
    capturedAt: new Date().toISOString(),
    totalJobsFromHeading: totalJobsHeading,
    jobsOnPage: jobs.length,
    jobs,
    pageHtml, // full response HTML at end
  };

  try {
    fs.writeFileSync(filePath, JSON.stringify(record, null, 2), "utf-8");
    console.log(
      `   [saveShinePageData] ✓ Saved page ${pageNumber} with ${jobs.length} jobs -> ${filePath}`
    );
  } catch (err) {
    console.error(
      `   [saveShinePageData] ❌ Failed to write file ${filePath}:`,
      err
    );
    throw err;
  }
}

/**
 * Run one Shine search with pagination.
 */
async function runShineSearch(page: Page, cfg: ShineSearchConfig) {
  const label = cfg.label;
  console.log(
    `\n==============================\n[${label}] Shine search: "${cfg.query}" @ "${cfg.locationParam}"\n==============================`
  );

  // -------- Page 1 --------
  const page1Url = buildShineSearchUrl(cfg, 1);
  console.log(`\n[${label}] Page 1 URL: ${page1Url}`);

  console.log(`[${label}] Navigating to page 1...`);
  await page.goto(page1Url, { waitUntil: "networkidle" });
  console.log(`[${label}] Page 1 loaded, waiting 2s...`);
  await sleep(2000);
  await humanScrollAndMove(page);

  console.log(`[${label}] Scraping jobs for page 1...`);
  const jobsPage1 = await scrapeJobsOnCurrentPage(page);

  if (jobsPage1.length === 0) {
    console.log(
      `[${label}] No jobs found on page 1 – selectors may need tweaking. Stopping.`
    );
    return;
  }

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
    totalPages = 5; // fallback
  }

  console.log(`[${label}] Will fetch up to ${totalPages} pages.`);

  // Save page 1
  const page1Html = await page.content();
  await saveShinePageData({
    label,
    pageUrl: page1Url,
    pageNumber: 1,
    jobs: jobsPage1,
    totalJobsHeading: totalJobs,
    pageHtml: page1Html,
  });

  // -------- Page 2..N --------
  for (let pageNumber = 2; pageNumber <= totalPages; pageNumber++) {
    const url = buildShineSearchUrl(cfg, pageNumber);
    console.log(`\n[${label}] Page ${pageNumber}/${totalPages}: ${url}`);

    try {
      console.log(`[${label}] Navigating to page ${pageNumber}...`);
      await page.goto(url, { waitUntil: "networkidle" });
      console.log(`[${label}] Page ${pageNumber} loaded, waiting 2s...`);
      await sleep(2000);
      await humanScrollAndMove(page);

      console.log(`[${label}] Scraping jobs for page ${pageNumber}...`);
      const jobs = await scrapeJobsOnCurrentPage(page);

      if (jobs.length === 0) {
        console.log(
          `[${label}] Page ${pageNumber} returned 0 jobs – assuming end of results.`
        );
        break;
      }

      const pageHtml = await page.content();
      await saveShinePageData({
        label,
        pageUrl: url,
        pageNumber,
        jobs,
        totalJobsHeading: totalJobs,
        pageHtml,
      });

      console.log(
        `[${label}] Sleeping 8s before next page to be polite (current page=${pageNumber})...`
      );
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
 */
function getShineSearchConfigs(): ShineSearchConfig[] {
  return [
    {
      label: "pune_uiux",
      slug: "ui-ux",
      query: "ui ux",
      locationParam: "249", // Pune code as you used
      maxPages: 15,
    },
    // Add more configs if needed
    // {
    //   label: "bangalore_uiux",
    //   slug: "ui-ux",
    //   query: "ui ux",
    //   locationParam: "97",
    //   maxPages: 15,
    // },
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
      console.log(
        `\n[${cfg.label}] Sleeping 20s before next city/search (if any)...`
      );
      await sleep(20000);
    }

    console.log("\n🧹 Closing browser...");
    await browser.close();
    console.log("🎉 Done. Check data/output/<date>/shine/ for page JSONs");
  } catch (err) {
    console.error("💥 Fatal error in main():", err);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("💥 Unhandled error in main():", err);
  process.exit(1);
});
