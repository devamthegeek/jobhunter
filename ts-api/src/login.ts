import { chromium } from "playwright";

async function main() {
  const browser = await chromium.launch({ headless: false });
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
  await page.goto("https://www.naukri.com/", { waitUntil: "networkidle" });

  console.log("Please log in manually...");
  // Give yourself time to log in
  await page.waitForTimeout(120_000); // 2 minutes

  // After login, save your cookies + localStorage
  await context.storageState({ path: "naukri-auth.json" });
  console.log("Saved naukri-auth.json");

  await browser.close();
}

main();
