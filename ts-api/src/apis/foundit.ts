import { chromium, Page } from "playwright";
import * as fs from "fs";
import * as path from "path";

/* ==========================
 * Types
 * ========================== */

type FounditJob = {
  title: string;
  company: string;
  location: string;
  experience: string;
  salary: string;
  jobUrl: string;
  meta?: {
    posted?: string;
    extraLines?: string[];
  };
};

type FounditSearchConfig = {
  label: string; // e.g. "pune_uiux"
  slug: string; // e.g. "ui-ux-designer-jobs-in-pune"
  maxPages?: number; // optional hard cap
};

type SavePageArgs = {
  source: "foundit";
  label: string;
  cfg: FounditSearchConfig;
  pageNumber: number;
  pageUrl: string;
  jobs: FounditJob[];
  html: string;
};

/* ==========================
 * Config / Utils
 * ========================== */

const OUTPUT_DIR = path.join("data", "output");

function sleep(ms: number) {
  return new Promise<void>((resolve) => setTimeout(resolve, ms));
}

/**
 * Build Foundit search URL.
 *
 * Page 1:
 *   https://www.foundit.in/search/<slug>
 * Page 2+:
 *   https://www.foundit.in/search/<slug>-2
 *   https://www.foundit.in/search/<slug>-3
 */
function buildFounditSearchUrl(
  cfg: FounditSearchConfig,
  pageNumber: number
): string {
  const pageSlug =
    pageNumber <= 1 ? cfg.slug : `${cfg.slug}-${pageNumber.toString()}`;
  const url = `https://www.foundit.in/search/${pageSlug}`;
  return url;
}

/**
 * Small human-like scrolling and mouse movement.
 */
async function humanScrollAndMove(page: Page) {
  try {
    const viewport = page.viewportSize() || { width: 1366, height: 768 };
    console.log("   [HUMAN] Starting human-like scroll and mouse moves...");
    for (let i = 0; i < 3; i++) {
      const randX = 50 + Math.floor(Math.random() * (viewport.width - 100));
      const randY = 100 + Math.floor(Math.random() * (viewport.height - 200));

      await page.mouse.move(randX, randY, { steps: 15 });
      await page.waitForTimeout(400 + Math.random() * 400);

      await page.mouse.wheel(0, viewport.height * 0.7);
      await page.waitForTimeout(700 + Math.random() * 700);
    }

    await page.waitForTimeout(1500 + Math.random() * 1500);
    console.log("   [HUMAN] Human scroll completed.");
  } catch (err) {
    console.error("   [WARN] humanScrollAndMove failed:", err);
  }
}

/**
 * Parse "Showing 1079 results For" style text for total result count.
 */
async function getTotalResultsFromPage(page: Page): Promise<number | null> {
  try {
    console.log("   [INFO] Trying to parse total results from page text...");
    const bodyText = (await page.textContent("body")) || "";
    const match = bodyText.match(/Showing\s+([\d,]+)\s+results/i);
    if (!match) {
      console.log("   [INFO] Could not find 'Showing X results' text.");
      return null;
    }
    const numStr = match[1].replace(/,/g, "");
    const total = parseInt(numStr, 10);
    if (Number.isNaN(total)) {
      console.log("   [INFO] Failed to parse number from:", numStr);
      return null;
    }
    console.log(`   [INFO] Total results parsed: ${total}`);
    return total;
  } catch (err) {
    console.error("   [WARN] getTotalResultsFromPage failed:", err);
    return null;
  }
}

/* ==========================
 * File Writing
 * ========================== */

function makeFounditFileName(
  cfg: FounditSearchConfig,
  pageNumber: number
): string {
  // e.g. "foundit_pune_uiux_page_1.json"
  const safeLabel = cfg.label.replace(/[^a-z0-9]+/gi, "_").toLowerCase();
  return `foundit_${safeLabel}_page_${pageNumber}.json`;
}

async function saveFounditPageData(args: SavePageArgs) {
  const { label, cfg, pageNumber, pageUrl, jobs, html, source } = args;

  const dateFolder = new Date().toISOString().split("T")[0]; // YYYY-MM-DD
  const dir = path.join(OUTPUT_DIR, dateFolder, "foundit");

  fs.mkdirSync(dir, { recursive: true });

  const fileName = makeFounditFileName(cfg, pageNumber);
  const filePath = path.join(dir, fileName);

  const record = {
    source,
    label,
    searchConfig: cfg,
    pageNumber,
    pageUrl,
    capturedAt: new Date().toISOString(),
    jobsOnPage: jobs.length,
    jobs,
    // keep raw HTML last so JSON is still somewhat human-readable at top
    rawHtml: html,
  };

  try {
    fs.writeFileSync(filePath, JSON.stringify(record, null, 2), "utf-8");
    console.log(
      `   💾 Saved Foundit page data → ${filePath} (jobsOnPage=${jobs.length})`
    );
  } catch (err) {
    console.error(`   [ERROR] Failed to write file ${filePath}:`, err);
    throw err;
  }
}

/* ==========================
 * Scraper: Single Page
 * ========================== */

/**
 * Scrape job data from current Foundit search page.
 *
 * NOTE:
 * - This is intentionally heuristic & verbose.
 * - You can refine selectors after inspecting DOM via DevTools.
 */
async function scrapeJobsOnCurrentPage(page: Page): Promise<FounditJob[]> {
  const jobs: FounditJob[] = [];

  // Strategy:
  // 1. Collect heading links that look like job titles: h2/h3 anchors.
  // 2. For each, locate its "card" ancestor.
  // 3. From card text, heuristically extract company, location, experience, salary.
  console.log("   [SCRAPE] Locating potential job title links (h2/h3 > a)...");

  const titleLinks = page.locator("h2 a, h3 a").filter({
    hasText: /./,
  });

  const totalLinks = await titleLinks.count();
  console.log(`   [SCRAPE] Found ${totalLinks} <h2>/<h3> anchor(s) on page.`);

  for (let i = 0; i < totalLinks; i++) {
    const titleEl = titleLinks.nth(i);

    const title = (await titleEl.textContent().catch(() => null))?.trim() || "";
    const href = (await titleEl.getAttribute("href").catch(() => null)) || "";

    if (!title || !href) {
      console.log(
        `   [SCRAPE] Skipping heading #${i} – missing title or href.`
      );
      continue;
    }

    // Try to construct absolute job URL
    const jobUrl = href.startsWith("http")
      ? href
      : new URL(href, "https://www.foundit.in").toString();

    // Try to find a "card" container around the title
    let card = titleEl.locator(
      "xpath=ancestor::*[contains(@class,'card') or contains(@class,'job') or contains(@class,'tuple')][1]"
    );
    if ((await card.count()) === 0) {
      // fallback: nearest ancestor div/section/article
      card = titleEl.locator(
        "xpath=ancestor::article[1] | ancestor::section[1] | ancestor::div[1]"
      );
    }

    const cardExists = (await card.count()) > 0;
    if (!cardExists) {
      console.log(
        `   [SCRAPE] No container card found for "${title}", using title-only job.`
      );
      jobs.push({
        title,
        company: "",
        location: "",
        experience: "",
        salary: "",
        jobUrl,
      });
      continue;
    }

    const cardTextRaw = (await card.innerText().catch(() => ""))?.trim() || "";
    if (!cardTextRaw) {
      console.log(
        `   [SCRAPE] Empty card text for "${title}", using title-only job.`
      );
      jobs.push({
        title,
        company: "",
        location: "",
        experience: "",
        salary: "",
        jobUrl,
      });
      continue;
    }

    const lines = cardTextRaw
      .split(/\n+/)
      .map((l) => l.trim())
      .filter(Boolean);

    // Debug: show first few lines for this card
    console.log(
      `   [SCRAPE] Card #${i} "${title}" raw lines (up to 8):`,
      lines.slice(0, 8)
    );

    // Company often appears right after the title line in Foundit listing.
    let company = "";
    if (lines.length > 1) {
      // Skip lines that are identical to title or obviously noise
      const possibleCompany = lines[1];
      if (
        possibleCompany.toLowerCase() !== title.toLowerCase() &&
        possibleCompany.length > 1
      ) {
        company = possibleCompany;
      }
    }

    // Location & Experience heuristics
    let location = "";
    let experience = "";
    let salary = "";
    let posted = "";

    for (const line of lines) {
      const lower = line.toLowerCase();

      // years of experience
      if (
        !experience &&
        (/\d+\s*-\s*\d+\s*yrs?/i.test(line) ||
          /\d+\+?\s*yrs?/i.test(line) ||
          /experience/i.test(line))
      ) {
        experience = line;
      }

      // salary
      if (
        !salary &&
        (/[₹$]/.test(line) ||
          /lpa/i.test(line) ||
          /per\s+(month|annum|year)/i.test(line))
      ) {
        salary = line;
      }

      // location (contains "India" or major cities etc.)
      if (
        !location &&
        (/\b(india|pune|mumbai|bengaluru|bangalore|hyderabad|chennai|delhi|noida|gurugram|ahmedabad|navi mumbai)\b/i.test(
          line
        ) ||
          /,/.test(line))
      ) {
        location = line;
      }

      // posted/early applicant info
      if (!posted && /posted/i.test(line)) {
        posted = line;
      }
    }

    // Additional meta lines: store some context if needed
    const extraLines = lines.slice(0, 20); // cap, just in case

    jobs.push({
      title,
      company,
      location,
      experience,
      salary,
      jobUrl,
      meta: {
        posted,
        extraLines,
      },
    });
  }

  console.log(
    `   [SCRAPE] Parsed ${jobs.length} job(s) from this Foundit page.`
  );
  return jobs;
}

/* ==========================
 * Scraper: One Search (with pagination)
 * ========================== */

async function runFounditSearch(page: Page, cfg: FounditSearchConfig) {
  const label = cfg.label;

  console.log(
    `\n==============================\n[${label}] Foundit search: slug="${cfg.slug}"\n==============================`
  );

  // ---- PAGE 1 ----
  const page1Url = buildFounditSearchUrl(cfg, 1);
  console.log(`\n[${label}] Page 1 URL → ${page1Url}`);

  console.log(`[${label}] Navigating to Page 1...`);
  await page.goto(page1Url, { waitUntil: "networkidle" });
  console.log(`[${label}] Page 1 loaded. Waiting a bit for dynamic content...`);
  await sleep(2000);
  await humanScrollAndMove(page);

  console.log(`[${label}] Scraping jobs on Page 1...`);
  const jobsPage1 = await scrapeJobsOnCurrentPage(page);

  const htmlPage1 = await page.content();
  await saveFounditPageData({
    source: "foundit",
    label,
    cfg,
    pageNumber: 1,
    pageUrl: page1Url,
    jobs: jobsPage1,
    html: htmlPage1,
  });

  if (jobsPage1.length === 0) {
    console.log(
      `[${label}] WARNING: Zero jobs parsed on Page 1. Selectors may need tweaking. Stopping search.`
    );
    return;
  }

  // ---- Determine total pages ----
  const totalResults = await getTotalResultsFromPage(page);
  const perPage = jobsPage1.length;

  let totalPagesFromSite: number | null = null;
  if (totalResults && perPage > 0) {
    totalPagesFromSite = Math.ceil(totalResults / perPage);
  }

  console.log(
    `[${label}] totalResults=${totalResults}, perPage=${perPage}, totalPagesFromSite=${totalPagesFromSite}`
  );

  let totalPages: number;
  if (cfg.maxPages && totalPagesFromSite) {
    totalPages = Math.min(cfg.maxPages, totalPagesFromSite);
  } else if (cfg.maxPages) {
    totalPages = cfg.maxPages;
  } else if (totalPagesFromSite) {
    totalPages = totalPagesFromSite;
  } else {
    totalPages = 5; // fallback default
  }

  // Never go below 1
  if (totalPages < 1) totalPages = 1;

  console.log(`[${label}] Will attempt to fetch up to ${totalPages} page(s).`);

  // ---- PAGES 2..N ----
  for (let pageNumber = 2; pageNumber <= totalPages; pageNumber++) {
    const url = buildFounditSearchUrl(cfg, pageNumber);
    console.log(`\n[${label}] Page ${pageNumber}/${totalPages} URL → ${url}`);

    try {
      console.log(
        `[${label}] Navigating to Page ${pageNumber} (sleeping 4s before)...`
      );
      await sleep(4000);
      await page.goto(url, { waitUntil: "networkidle" });
      console.log(`[${label}] Page ${pageNumber} loaded.`);
      await sleep(2000);
      await humanScrollAndMove(page);

      console.log(`[${label}] Scraping jobs on Page ${pageNumber}...`);
      const jobs = await scrapeJobsOnCurrentPage(page);

      const html = await page.content();
      await saveFounditPageData({
        source: "foundit",
        label,
        cfg,
        pageNumber,
        pageUrl: url,
        jobs,
        html,
      });

      if (jobs.length === 0) {
        console.log(
          `[${label}] Page ${pageNumber} returned ZERO jobs – assuming end of results; stopping pagination.`
        );
        break;
      }

      console.log(
        `[${label}] Finished Page ${pageNumber}. Sleeping 8s before next page...`
      );
      await sleep(8000);
    } catch (err) {
      console.error(`[${label}] ERROR while scraping Page ${pageNumber}:`, err);
      console.log(`[${label}] Breaking pagination loop due to error.`);
      break;
    }
  }

  console.log(`[${label}] ✅ Completed Foundit search.`);
}

/* ==========================
 * Search Configs
 * ========================== */

function getFounditSearchConfigs(): FounditSearchConfig[] {
  return [
    {
      label: "pune_uiux",
      slug: "ui-ux-designer-jobs-in-pune",
      maxPages: 15, // tweak as you like
    },
    // Add more configs here:
    // {
    //   label: "mumbai_uiux",
    //   slug: "ui-ux-designer-jobs-in-mumbai",
    //   maxPages: 10,
    // },
  ];
}

/* ==========================
 * main()
 * ========================== */

async function main() {
  try {
    console.log("🚀 Launching Playwright browser for Foundit scraper...");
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

    console.log("\n📍 Opening Foundit home (optional warm-up)...");
    try {
      await page.goto("https://www.foundit.in", { waitUntil: "networkidle" });
      console.log("✅ Foundit home loaded.");
      await sleep(4000);
    } catch (err) {
      console.error("⚠️ Could not load Foundit home (continuing anyway):", err);
    }

    const configs = getFounditSearchConfigs();
    console.log(
      `\n🔧 Foundit search configs to run: ${configs
        .map((c) => c.label)
        .join(", ")}`
    );

    for (let i = 0; i < configs.length; i++) {
      const cfg = configs[i];
      console.log(
        `\n🔄 Starting Foundit search ${i + 1}/${configs.length}: [${
          cfg.label
        }]`
      );
      await runFounditSearch(page, cfg);
      console.log(
        `\n[${cfg.label}] Sleeping 20s before next Foundit search (if any)...`
      );
      await sleep(20000);
    }

    console.log("\n🧹 Closing browser...");
    await browser.close();
    console.log(
      "🎉 Done. Check data/output/<DATE>/foundit/ for page JSON files."
    );
  } catch (err) {
    console.error("💥 Fatal error in main():", err);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("💥 Unhandled error in main():", err);
  process.exit(1);
});
