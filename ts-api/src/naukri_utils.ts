const base_path = "https://www.naukri.com/ui-ux-jobs?experience=1";

const city_map = {
  Pune: [139],
  Bengaluru: [97],
  Mumbai: [9509, 134, 138, 323],
  Ahmedabad: [51],
  Chennai: [183],
};
const city_codes = Object.values(city_map).flat();

const query_map: { [key: string]: number[] } = {
  cityTypeGid: city_codes,
};

export function buildNaukriUrls(): string[] {
  const urls: string[] = [];
  for (const [key, values] of Object.entries(query_map)) {
    for (const value of values) {
      const url = `${base_path}&${key}=${value}`;
      urls.push(url);
    }
  }
  return urls;
}

export function buildPageUrl(baseUrl: string, pageNumber: number): string {
  if (pageNumber === 1) return baseUrl;

  const u = new URL(baseUrl);
  // e.g. "/ui-ux-jobs" -> "/ui-ux-jobs-2"
  const pathname = u.pathname; // "/ui-ux-jobs"
  const newPathname = pathname.replace(/\/([^/]+)$/, (_match, slug) => {
    return `/${slug}-${pageNumber}`;
  });
  u.pathname = newPathname;
  return u.toString();
}

export function makeFileName(pageUrl: string): string {
  const u = new URL(pageUrl);
  const city = u.searchParams.get("cityTypeGid") || "unknown";

  // "ui-ux-jobs-3" -> "ui_ux_jobs_3"
  const slug = u.pathname.replace(/^\//, "").replace(/-/g, "_");

  return `${slug}_city_${city}.json`;
}

export async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}
