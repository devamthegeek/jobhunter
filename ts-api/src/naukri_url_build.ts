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

console.log(buildNaukriUrls());
