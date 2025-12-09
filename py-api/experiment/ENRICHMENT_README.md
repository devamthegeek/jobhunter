# Company Data Enrichment Scripts

This directory contains scripts to enrich company data from CSV files with online information.

## Scripts Overview

### 1. `enrich_company_data.py` (Basic/Demo Version)

A template implementation showing the structure for company enrichment with placeholder search functions.

**Use this if:** You want to implement your own search logic with specific APIs.

### 2. `enrich_company_data_advanced.py` (Working Version)

A functional implementation that actually searches online using DuckDuckGo and web scraping.

**Use this for:** Actual enrichment with real search results.

## Features

### Data Enriched

For each company in the CSV, the script attempts to find:

1. **Website** - Official company website
2. **LinkedIn Page** - Company LinkedIn profile
3. **Google Maps Link** - Location on Google Maps
4. **Company About** - Description/about information
5. **Company Size** - Employee count (estimated)
6. **Glassdoor Availability** - Whether company is on Glassdoor (yes/no)
7. **Company Ratings** - Ratings from Glassdoor or similar sites

### Key Features

- ✅ **Rate Limited**: 20 companies per minute (3 seconds per company)
- ✅ **Checkpoint System**: Auto-saves progress every 10 companies
- ✅ **Resume Support**: Can stop and restart without losing progress
- ✅ **Detailed Logging**: Shows progress for each company
- ✅ **Error Handling**: Continues processing even if individual companies fail

## Installation

### Required Packages

```bash
pip install requests beautifulsoup4
```

### Optional (for better results)

```bash
pip install selenium googlesearch-python
```

## Usage

### Basic Usage

```bash
cd /Users/dnarka01/projects/dtg/jhunter/py-api/experiment
python enrich_company_data_advanced.py
```

The script will:

1. Load the filtered companies CSV
2. Ask how many companies to process
3. Search online for each company's details
4. Save results to JSON with checkpoint support

### Input File

- **Location**: `../data/filtered_companies.csv`
- **Contains**: 685,003 filtered companies with 9 company types and 4 ROC codes

### Output Files

- **enriched_companies.json**: Final output with all enriched data
- **enrichment_checkpoint.json**: Progress checkpoint (can be deleted to restart)
- **Format**: JSON with metadata and array of enriched company records

## Output JSON Structure

```json
{
  "metadata": {
    "total_companies": 20,
    "last_updated": "2025-12-08T18:45:00",
    "source_csv": "../data/filtered_companies.csv",
    "rate_limit": "20 companies per minute"
  },
  "companies": [
    {
      "cin": "U12345XX1990PTC123456",
      "company_name": "Example Company Private Limited",
      "roc_code": "ROC Mumbai",
      "location": "Mumbai, Maharashtra, India",
      "company_category": "Company limited by shares",
      "industrial_classification": "Business Services",
      "enrichment": {
        "website": "https://example.com",
        "linkedin_page": "https://linkedin.com/company/example",
        "google_maps_link": "https://google.com/maps/search/...",
        "company_about": "Company description...",
        "company_size": "51-200 employees",
        "glassdoor_available": "yes",
        "glassdoor_url": "https://glassdoor.com/...",
        "company_ratings": {
          "glassdoor_rating": 4.2,
          "google_rating": null,
          "overall_rating": 4.2
        },
        "enrichment_timestamp": "2025-12-08T18:45:30",
        "enrichment_status": "completed"
      }
    }
  ]
}
```

## Processing Strategy

### For Small Batches (Testing)

```bash
python enrich_company_data_advanced.py
# Enter: 20
```

Processes 20 companies in ~1 minute.

### For Large Batches

The script can process continuously with checkpoints:

- Process 100 companies at a time
- Takes ~5 minutes per batch
- Auto-saves every 10 companies
- Can stop anytime with Ctrl+C

### Resume from Checkpoint

If interrupted, just run again:

```bash
python enrich_company_data_advanced.py
```

It will automatically continue from where it left off.

## Rate Limiting

- **20 companies per minute** (3 seconds per company)
- Respects website ToS and robots.txt
- Built-in delays between requests
- Can be adjusted in `RATE_LIMIT_SECONDS` variable

## Improving Results

### For Better Accuracy

1. **Google Custom Search API**

   - More reliable than DuckDuckGo
   - Requires API key (100 free queries/day)
   - Better ranking of results

2. **LinkedIn API**

   - Official company data
   - Requires LinkedIn Developer account
   - More accurate employee counts

3. **Third-party APIs**

   - Clearbit: Company data and logos
   - Hunter.io: Email and company info
   - Glassdoor API: Official ratings

4. **Selenium for JavaScript sites**
   - Some sites require JavaScript rendering
   - Slower but more reliable
   - Can handle dynamic content

### Example: Adding Google Custom Search

```python
def search_google_api(query):
    api_key = "YOUR_API_KEY"
    cx = "YOUR_SEARCH_ENGINE_ID"
    url = f"https://www.googleapis.com/customsearch/v1?q={query}&key={api_key}&cx={cx}"
    response = requests.get(url)
    return response.json()['items']
```

## Troubleshooting

### Issue: No results found

- **Solution**: Company name might need normalization (remove "Private Limited", "Pvt Ltd", etc.)
- **Try**: Adjust search queries to be more specific

### Issue: Rate limited by websites

- **Solution**: Increase `RATE_LIMIT_SECONDS` to 5 or more
- **Try**: Use rotating proxies or API services

### Issue: Checkpoint not loading

- **Solution**: Delete `enrichment_checkpoint.json` to start fresh
- **Check**: File permissions and JSON validity

### Issue: Memory error with large datasets

- **Solution**: Process in smaller batches (50-100 at a time)
- **Try**: Clear checkpoint after each batch completion

## Best Practices

1. **Start Small**: Test with 10-20 companies first
2. **Monitor Results**: Check output JSON quality
3. **Adjust Queries**: Modify search terms based on results
4. **Use Checkpoints**: Don't process everything at once
5. **Respect Limits**: Don't abuse rate limits or APIs
6. **Verify Data**: Manually check a sample of results

## Legal & Ethical Considerations

- ⚠️ Respect website Terms of Service
- ⚠️ Follow robots.txt guidelines
- ⚠️ Use appropriate rate limiting
- ⚠️ Consider API-based solutions for commercial use
- ⚠️ Don't scrape personal data without consent

## Next Steps

After enrichment:

1. Review the `enriched_companies.json` file
2. Check data quality and completeness
3. Implement additional enrichment sources as needed
4. Consider building a database for the enriched data
5. Set up periodic updates for company information

## Support

For issues or improvements:

1. Check the script logs for error messages
2. Verify input CSV format matches expected headers
3. Test with a small batch first
4. Adjust rate limits if needed
5. Consider implementing additional data sources
