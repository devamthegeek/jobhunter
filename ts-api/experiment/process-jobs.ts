import * as fs from "fs";
import * as path from "path";

// =========================
// TYPE DEFINITIONS
// =========================

interface JobListing {
  jobId: string;
  title: string;
  companyName: string;
  location: string;
  experience: string;
  salary: string;
  skills: string[];
  jobDescription: string;
  postedDate: string;
  jobUrl: string;
  employmentType?: string;
  education?: string;
  industry?: string;
  companyRating?: string;
  numberOfApplicants?: string;
  [key: string]: any; // Allow other fields
}

interface ProcessedData {
  totalJobs: number;
  capturedAt: string;
  jobs: JobListing[];
}

interface FilterOptions {
  minExperience?: number;
  maxExperience?: number;
  locations?: string[];
  skills?: string[];
  employmentType?: string[];
  minSalary?: number;
  companyNames?: string[];
}

// =========================
// DATA EXTRACTION
// =========================

function extractJobFromApiResponse(apiData: any): JobListing[] {
  const jobs: JobListing[] = [];

  try {
    // Adjust these paths based on actual API response structure
    // Common patterns in Naukri API:
    const jobCards =
      apiData?.jobDetails || apiData?.jobs || apiData?.data || [];

    if (!Array.isArray(jobCards)) {
      return jobs;
    }

    for (const job of jobCards) {
      try {
        const extracted: JobListing = {
          jobId: job.jobId || job.id || "",
          title: job.title || job.jobTitle || "",
          companyName: job.companyName || job.company || "",
          location: formatLocation(
            job.placeholders || job.location || job.jobLocation || ""
          ),
          experience: job.experienceText || job.experience || "",
          salary: formatSalary(job.salaryDetail || job.salary),
          skills: extractSkills(
            job.tagsAndSkills || job.skills || job.keySkills || ""
          ),
          jobDescription: job.jobDescription || job.description || "",
          postedDate:
            job.createdDate || job.postedDate || job.uploadedDate || "",
          jobUrl:
            job.jobUrl || `https://www.naukri.com/job-listings-${job.jobId}`,
          employmentType: job.employmentType || job.jobType || "",
          education: job.education || job.qualification || "",
          industry: job.industry || "",
          companyRating: job.rating || job.companyRating || "",
          numberOfApplicants: job.numberOfApplicants || job.applicants || "",
        };

        jobs.push(extracted);
      } catch (err) {
        console.error("Error extracting individual job:", err);
      }
    }
  } catch (err) {
    console.error("Error processing API data:", err);
  }

  return jobs;
}

function formatLocation(location: any): string {
  if (typeof location === "string") return location;

  // Handle placeholders array from Naukri API
  if (Array.isArray(location)) {
    // Find the location placeholder object
    const locationObj = location.find((item: any) => item.type === "location");
    if (locationObj?.label) return locationObj.label;

    // Fallback: join all labels
    return location
      .map((item: any) => item.label || item)
      .filter(Boolean)
      .join(", ");
  }

  if (location?.label) return location.label;
  return "";
}

function extractSkills(skills: any): string[] {
  if (typeof skills === "string") {
    return skills
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
  }
  if (Array.isArray(skills)) {
    return skills
      .map((s) => (typeof s === "string" ? s : s.label || ""))
      .filter(Boolean);
  }
  return [];
}

function formatSalary(salary: any): string {
  if (typeof salary === "string") return salary;

  // Handle salary object from Naukri API
  if (salary && typeof salary === "object") {
    if (salary.hideSalary || !salary.minimumSalary) {
      return "Not disclosed";
    }

    const min = salary.minimumSalary;
    const max = salary.maximumSalary;
    const currency = salary.currency || "INR";

    // Convert to lakhs
    const minLakhs = (min / 100000).toFixed(1);
    const maxLakhs = (max / 100000).toFixed(1);

    return `${minLakhs} - ${maxLakhs} Lakhs ${currency}`;
  }

  return "Not disclosed";
}

// =========================
// PROCESSING
// =========================

function processNDJSON(inputFile: string): ProcessedData {
  console.log(`📖 Reading: ${inputFile}`);

  const content = fs.readFileSync(inputFile, "utf-8");
  const lines = content.split("\n").filter((line) => line.trim());

  const allJobs: JobListing[] = [];
  const seenJobIds = new Set<string>();

  for (const line of lines) {
    try {
      const record = JSON.parse(line);
      const extractedJobs = extractJobFromApiResponse(record.data);

      // Deduplicate by jobId
      for (const job of extractedJobs) {
        if (job.jobId && !seenJobIds.has(job.jobId)) {
          seenJobIds.add(job.jobId);
          allJobs.push(job);
        }
      }
    } catch (err) {
      console.error("Error parsing line:", err);
    }
  }

  return {
    totalJobs: allJobs.length,
    capturedAt: new Date().toISOString(),
    jobs: allJobs,
  };
}

// =========================
// FILTERING
// =========================

function filterJobs(jobs: JobListing[], filters: FilterOptions): JobListing[] {
  return jobs.filter((job) => {
    // Experience filter
    if (
      filters.minExperience !== undefined ||
      filters.maxExperience !== undefined
    ) {
      const exp = parseExperience(job.experience);
      if (
        filters.minExperience !== undefined &&
        exp.min < filters.minExperience
      ) {
        return false;
      }
      if (
        filters.maxExperience !== undefined &&
        exp.max > filters.maxExperience
      ) {
        return false;
      }
    }

    // Location filter
    if (filters.locations && filters.locations.length > 0) {
      const jobLocation = job.location.toLowerCase();
      const matches = filters.locations.some((loc) =>
        jobLocation.includes(loc.toLowerCase())
      );
      if (!matches) return false;
    }

    // Skills filter (job must have at least one of the specified skills)
    if (filters.skills && filters.skills.length > 0) {
      const jobSkills = job.skills.map((s) => s.toLowerCase());
      const matches = filters.skills.some((skill) =>
        jobSkills.some((js) => js.includes(skill.toLowerCase()))
      );
      if (!matches) return false;
    }

    // Employment type filter
    if (filters.employmentType && filters.employmentType.length > 0) {
      const jobType = job.employmentType?.toLowerCase() || "";
      const matches = filters.employmentType.some((type) =>
        jobType.includes(type.toLowerCase())
      );
      if (!matches) return false;
    }

    // Salary filter
    if (filters.minSalary !== undefined) {
      const salary = parseSalary(job.salary);
      if (salary.min < filters.minSalary) {
        return false;
      }
    }

    // Company names filter
    if (filters.companyNames && filters.companyNames.length > 0) {
      const company = job.companyName.toLowerCase();
      const matches = filters.companyNames.some((name) =>
        company.includes(name.toLowerCase())
      );
      if (!matches) return false;
    }

    return true;
  });
}

function parseExperience(exp: string): { min: number; max: number } {
  const match = exp.match(/(\d+)\s*-\s*(\d+)/);
  if (match) {
    return { min: parseInt(match[1]), max: parseInt(match[2]) };
  }
  const single = exp.match(/(\d+)/);
  if (single) {
    const val = parseInt(single[1]);
    return { min: val, max: val };
  }
  return { min: 0, max: 999 };
}

function parseSalary(salary: string): { min: number; max: number } {
  // Extract numbers from salary string (handles lakhs, thousands, etc.)
  const numbers = salary.match(/(\d+(?:\.\d+)?)/g);
  if (!numbers || numbers.length === 0) {
    return { min: 0, max: 0 };
  }

  const values = numbers.map(parseFloat);

  // Handle lakhs conversion
  if (salary.toLowerCase().includes("lakh")) {
    const converted = values.map((v) => v * 100000);
    return { min: Math.min(...converted), max: Math.max(...converted) };
  }

  return { min: Math.min(...values), max: Math.max(...values) };
}

// =========================
// OUTPUT
// =========================

function saveBeautified(data: ProcessedData, outputFile: string) {
  fs.mkdirSync(path.dirname(outputFile), { recursive: true });
  fs.writeFileSync(outputFile, JSON.stringify(data, null, 2), "utf-8");
  console.log(`✅ Saved beautified JSON: ${outputFile}`);
}

function saveFiltered(
  jobs: JobListing[],
  outputFile: string,
  filterName: string
) {
  fs.mkdirSync(path.dirname(outputFile), { recursive: true });
  const data = {
    filterName,
    totalJobs: jobs.length,
    filteredAt: new Date().toISOString(),
    jobs,
  };
  fs.writeFileSync(outputFile, JSON.stringify(data, null, 2), "utf-8");
  console.log(`✅ Saved filtered results (${jobs.length} jobs): ${outputFile}`);
}

function generateSummary(data: ProcessedData): string {
  const summary: any = {
    totalJobs: data.totalJobs,
    topCompanies: getTopCompanies(data.jobs, 10),
    topLocations: getTopLocations(data.jobs, 10),
    topSkills: getTopSkills(data.jobs, 15),
    experienceLevels: categorizeExperience(data.jobs),
    employmentTypes: countEmploymentTypes(data.jobs),
  };

  return JSON.stringify(summary, null, 2);
}

function getTopCompanies(jobs: JobListing[], limit: number) {
  const counts: Record<string, number> = {};
  jobs.forEach((job) => {
    if (job.companyName) {
      counts[job.companyName] = (counts[job.companyName] || 0) + 1;
    }
  });
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name, count]) => ({ name, count }));
}

function getTopLocations(jobs: JobListing[], limit: number) {
  const counts: Record<string, number> = {};
  jobs.forEach((job) => {
    if (job.location) {
      counts[job.location] = (counts[job.location] || 0) + 1;
    }
  });
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name, count]) => ({ name, count }));
}

function getTopSkills(jobs: JobListing[], limit: number) {
  const counts: Record<string, number> = {};
  jobs.forEach((job) => {
    job.skills.forEach((skill) => {
      counts[skill] = (counts[skill] || 0) + 1;
    });
  });
  return Object.entries(counts)
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([name, count]) => ({ name, count }));
}

function categorizeExperience(jobs: JobListing[]) {
  const categories = {
    fresher: 0,
    junior: 0,
    mid: 0,
    senior: 0,
    unknown: 0,
  };

  jobs.forEach((job) => {
    const exp = parseExperience(job.experience);
    if (exp.max === 0) categories.fresher++;
    else if (exp.max <= 2) categories.junior++;
    else if (exp.max <= 5) categories.mid++;
    else if (exp.max > 5) categories.senior++;
    else categories.unknown++;
  });

  return categories;
}

function countEmploymentTypes(jobs: JobListing[]) {
  const counts: Record<string, number> = {};
  jobs.forEach((job) => {
    const type = job.employmentType || "Unknown";
    counts[type] = (counts[type] || 0) + 1;
  });
  return counts;
}

// =========================
// MAIN
// =========================

async function main() {
  const inputFile = path.join(
    process.cwd(),
    "data",
    "output",
    "naukri_jobs.ndjson"
  );
  const outputDir = path.join(process.cwd(), "data", "processed");

  // 1. Process and beautify
  console.log("\n🔄 Processing NDJSON file...\n");
  const processedData = processNDJSON(inputFile);
  console.log(`\n📊 Total jobs extracted: ${processedData.totalJobs}\n`);

  // 2. Save beautified version
  const beautifiedFile = path.join(outputDir, "all_jobs.json");
  saveBeautified(processedData, beautifiedFile);

  // 3. Generate summary
  const summaryFile = path.join(outputDir, "summary.json");
  fs.writeFileSync(summaryFile, generateSummary(processedData), "utf-8");
  console.log(`✅ Saved summary: ${summaryFile}`);

  // 4. Apply city-based filters with keyword matching
  console.log("\n🔍 Applying city-based filters with keyword matching...\n");

  // Keywords configuration
  const TO_HAVE = ["Designer"];
  const NOT_TO_HAVE = [
    "Developer",
    "Engineer",
    "Tester",
    "Programmer",
    "Analyst",
    "Consultant",
    "Lead",
    "Manager",
  ];

  // Cities to filter
  const cities = [
    { name: "Bangalore", variations: ["Bangalore", "Bengaluru"] },
    { name: "Mumbai", variations: ["Mumbai", "Bombay"] },
    {
      name: "Ahmedabad",
      variations: ["Ahmedabad", "Gandhinagar"],
    },
    { name: "Pune", variations: ["Pune"] },
    { name: "Hyderabad", variations: ["Hyderabad"] },
    { name: "Chennai", variations: ["Chennai"] },
  ];

  for (const city of cities) {
    console.log(`\n📍 Processing: ${city.name}\n`);

    // Step 1: Filter by city and junior level (0-3 years)
    const cityJuniorJobs = filterJobs(processedData.jobs, {
      locations: city.variations,
      minExperience: 0,
      maxExperience: 3,
    });

    console.log(
      `   Total junior jobs in ${city.name}: ${cityJuniorJobs.length}`
    );

    // Step 2: Categorize based on keywords
    const matchedJobs: JobListing[] = [];
    const potentialJobs: JobListing[] = [];
    const rejectedJobs: JobListing[] = [];

    for (const job of cityJuniorJobs) {
      const title = job.title.toLowerCase();

      const hasToHave = TO_HAVE.some((keyword) =>
        title.includes(keyword.toLowerCase())
      );
      const hasNotToHave = NOT_TO_HAVE.some((keyword) =>
        title.includes(keyword.toLowerCase())
      );

      if (hasToHave && !hasNotToHave) {
        // Perfect match: Has desired keyword and no excluded keywords
        matchedJobs.push(job);
      } else if (!hasNotToHave && !hasToHave) {
        // Potential: No excluded keywords but also no desired keywords
        potentialJobs.push(job);
      } else {
        // Rejected: Has excluded keywords
        rejectedJobs.push(job);
      }
    }

    console.log(`   ✅ Matched (Designer): ${matchedJobs.length}`);
    console.log(
      `   🤔 Potential (no excluded keywords): ${potentialJobs.length}`
    );
    console.log(
      `   ❌ Rejected (has excluded keywords): ${rejectedJobs.length}`
    );

    // Save filtered results for this city
    const cityDir = path.join(outputDir, "by_city", city.name.toLowerCase());

    if (matchedJobs.length > 0) {
      saveFiltered(
        matchedJobs,
        path.join(cityDir, "designer_junior.json"),
        `${city.name} - Junior Designer Jobs`
      );
    }

    if (potentialJobs.length > 0) {
      saveFiltered(
        potentialJobs,
        path.join(cityDir, "potential_junior.json"),
        `${city.name} - Potential Junior Jobs (no excluded keywords)`
      );
    }

    if (rejectedJobs.length > 0) {
      saveFiltered(
        rejectedJobs,
        path.join(cityDir, "rejected_junior.json"),
        `${city.name} - Rejected Junior Jobs (has excluded keywords)`
      );
    }
  }

  console.log(
    "\n✨ Processing complete! Check the 'data/processed' folder for results.\n"
  );
}

main().catch((err) => {
  console.error("Fatal error:", err);
  process.exit(1);
});
