import { chromium, Page } from "playwright";
import * as fs from "fs";
import * as path from "path";

/**
 * Simple sleep helper
 */
function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * One job record from Indeed results
 */
type IndeedJob = {
  title: string;
  company: string;
  location: string;
  jobUrl: string;
};

/**
 * Build an Indeed search URL with pagination.
 * `pageIndex` is 0-based: 0 -> start=0, 1 -> start=10, etc.
 */
function buildIndeedSearchUrl(
  query: string,
  location: string,
  pageIndex: number
): string {
  const base = "https://in.indeed.com/jobs";
  const params = new URLSearchParams({
    q: query,
    l: location,
    start: String(pageIndex * 10), // 10 results per page
  });

  return `${base}?${params.toString()}`;
}

/**
 * Optional: tiny human-like scroll to look less bot-ish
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
  } catch (error) {
    console.error("[ERROR] humanScrollAndMove failed:", error);
  }
}

/**
 * Scrape one Indeed search page (HTML parsing).
 * Returns array of jobs found on that page.
 */
async function scrapeIndeedPage(page: Page, url: string): Promise<IndeedJob[]> {
  console.log(`\n🌐 Navigating to: ${url}`);
  await page.goto(url, { waitUntil: "networkidle" });

  // Small delay + human-ish scroll
  await sleep(2000);
  await humanScrollAndMove(page);

  const jobs: IndeedJob[] = [];

  // These selectors may need minor tweaks if Indeed changes their HTML.
  const cards = page.locator("div.job_seen_beacon"); // Job card container
  const count = await cards.count();
  console.log(`🔎 Found ${count} job cards on this page (raw count).`);

  for (let i = 0; i < count; i++) {
    const card = cards.nth(i);

    const title =
      (await card.locator("h2.jobTitle a").first().textContent())?.trim() || "";

    const href = await card
      .locator("h2.jobTitle a")
      .first()
      .getAttribute("href");

    const company =
      (await card.locator(".companyName").first().textContent())?.trim() || "";

    const location =
      (await card.locator(".companyLocation").first().textContent())?.trim() ||
      "";

    if (!href || !title) {
      continue;
    }

    // Indeed often uses relative URLs (e.g. /rc/clk..., /viewjob?jk=...)
    const jobUrl = href.startsWith("http")
      ? href
      : new URL(href, "https://in.indeed.com").toString();

    jobs.push({ title, company, location, jobUrl });
  }

  console.log(`✅ Parsed ${jobs.length} jobs from this page.`);
  return jobs;
}

/**
 * Run one Indeed search (for one query + location).
 * - Paginates up to `maxPages`
 * - Saves results to NDJSON file
 */
async function runIndeedSearch(
  page: Page,
  label: string,
  query: string,
  location: string,
  maxPages: number = 5
) {
  console.log(
    `\n==============================\n[${label}] Indeed search: "${query}" @ "${location}"\n==============================`
  );

  const OUTPUT_FILE = path.join("data", "output", `indeed_${label}.ndjson`);
  fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true });

  const appendJob = (job: IndeedJob) => {
    const line = JSON.stringify({ label, query, ...job }) + "\n";
    fs.appendFileSync(OUTPUT_FILE, line);
  };

  for (let pageIndex = 0; pageIndex < maxPages; pageIndex++) {
    const url = buildIndeedSearchUrl(query, location, pageIndex);
    console.log(`\n[${label}] 📄 Page ${pageIndex + 1}/${maxPages}: ${url}`);

    try {
      const jobs = await scrapeIndeedPage(page, url);

      jobs.forEach(appendJob);

      if (jobs.length === 0) {
        console.log(
          `[${label}] No jobs returned on this page → stopping pagination.`
        );
        break;
      }

      // Rate limiting between pages
      console.log(`[${label}] 💤 Sleeping 10s before next page...`);
      await sleep(10_000);
    } catch (error) {
      console.error(
        `[${label}] ❌ Error while scraping page ${pageIndex + 1}:`,
        error
      );
      // Decide: break (stop this search) or continue (skip page)
      break;
    }
  }

  console.log(`[${label}] 🎯 Finished Indeed search.`);
}

/**
 * Configure all the searches you want to run on Indeed.
 * You can add more combinations here.
 */
async function startIndeedSearch(page: Page) {
  const searches: { label: string; query: string; location: string }[] = [
    {
      label: "pune_uiux",
      query: "UI UX Designer",
      location: "Pune, Maharashtra",
    },
    {
      label: "bangalore_uiux",
      query: "UI UX Designer",
      location: "Bengaluru, Karnataka",
    },
    // Add more searches if you like…
    // { label: "mumbai_uiux", query: "UI UX Designer", location: "Mumbai, Maharashtra" },
  ];

  for (let i = 0; i < searches.length; i++) {
    const s = searches[i];
    console.log(
      `\n🔄 Starting search ${i + 1}/${searches.length}: [${s.label}]`
    );
    await runIndeedSearch(page, s.label, s.query, s.location, 5);

    // Extra delay between different searches
    console.log(`[${s.label}] 💤 Sleeping 30s before next search...`);
    await sleep(30_000);
  }

  console.log(
    "\n✅ All Indeed searches completed. Check the NDJSON files in data/output/"
  );
}

/**
 * main() – launches Playwright browser and runs the Indeed scraper.
 */
async function main() {
  try {
    console.log("🚀 Launching Playwright browser...");
    const browser = await chromium.launch({
      headless: false, // visible browser so you can see what's happening
      slowMo: 50, // optional: slows actions a bit for more human-like behavior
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

    // Optional: open Indeed home once before running searches
    console.log("\n📍 Opening Indeed home page...");
    try {
      await page.goto("https://in.indeed.com", { waitUntil: "networkidle" });
      console.log("✅ Indeed home loaded");
      await sleep(5000);
    } catch (err) {
      console.error("⚠️ Could not load Indeed home, continuing anyway:", err);
    }

    // Run the configured searches
    await startIndeedSearch(page);

    // Close the browser when done
    console.log("\n🧹 Closing browser...");
    await browser.close();
    console.log("👋 Done.");
  } catch (error) {
    console.error("💥 Fatal error in main():", error);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error("💥 Unhandled error in main():", err);
  process.exit(1);
});
