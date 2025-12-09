import { promises as fs } from "fs";
import * as path from "path";
import { chromium, Browser } from "playwright";

type ScrapedResult = {
  url: string;
  status: "success" | "error";
  error?: string;
  title?: string | null;
  metaDescription?: string | null;
  canonicalUrl?: string | null;
  h1?: string | null;
  textSnippet?: string | null;
};

async function readUrlsFromFile(filePath: string): Promise<string[]> {
  const content = await fs.readFile(filePath, "utf-8");
  return content
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith("#"));
}

async function extractInfoFromPage(
  page: any
): Promise<Omit<ScrapedResult, "url" | "status">> {
  // Title
  const title = await page.title();

  // Meta description
  const metaDescription = await page
    .locator('meta[name="description"]')
    .getAttribute("content")
    .catch(() => null);

  // Canonical link
  const canonicalUrl = await page
    .locator('link[rel="canonical"]')
    .getAttribute("href")
    .catch(() => null);

  // First H1
  const h1 = await page
    .locator("h1")
    .first()
    .textContent()
    .catch(() => null);

  // Text snippet from body (first ~500 chars, cleaned)
  const rawText = await page
    .locator("body")
    .innerText()
    .catch(() => "");

  const cleanedText = rawText.replace(/\s+/g, " ").trim().slice(0, 500);

  return {
    title,
    metaDescription,
    canonicalUrl,
    h1,
    textSnippet: cleanedText || null,
  };
}

async function scrapeUrls(urlsFile: string, outputFile: string) {
  const urls = await readUrlsFromFile(urlsFile);
  if (urls.length === 0) {
    console.error("No URLs found in file:", urlsFile);
    return;
  }

  console.log(`Found ${urls.length} URLs. Starting browser...`);

  const browser: Browser = await chromium.launch({ headless: true });
  const results: ScrapedResult[] = [];

  try {
    const context = await browser.newContext();

    for (const url of urls) {
      console.log(`\n➡️  Scraping: ${url}`);
      const page = await context.newPage();

      try {
        await page.goto(url, {
          waitUntil: "networkidle", // wait for JS to settle
          timeout: 45000,
        });

        const data = await extractInfoFromPage(page);

        results.push({
          url,
          status: "success",
          ...data,
        });

        console.log(`   ✅ Done: ${data.title || "(no title)"}`);
      } catch (err: any) {
        console.error(`   ❌ Error for ${url}:`, err.message || err);
        results.push({
          url,
          status: "error",
          error: err?.message || String(err),
        });
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }

  // Ensure output directory exists
  await fs.mkdir(path.dirname(outputFile), { recursive: true });
  await fs.writeFile(outputFile, JSON.stringify(results, null, 2), "utf-8");

  console.log(`\n📁 Results saved to: ${outputFile}`);
}

async function main() {
  const urlsFile =
    process.argv[2] || path.join(process.cwd(), "data/sample.txt");
  const outputFile =
    process.argv[3] || path.join(process.cwd(), "extracted_info/output.json");

  console.log(`Using URLs file: ${urlsFile}`);
  console.log(`Output will be written to: ${outputFile}`);

  await scrapeUrls(urlsFile, outputFile);
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
