"""
Company Data Enrichment - Advanced Implementation

This script requires the following packages:
pip install requests beautifulsoup4 googlesearch-python selenium

For production use, you should also set up:
1. Google Custom Search API credentials
2. LinkedIn API access (or use scraping carefully)
3. Glassdoor scraping (be aware of ToS)

Note: Web scraping should respect robots.txt and website ToS.
Rate limiting is built-in to avoid overwhelming servers.
"""

import csv
import json
import time
import requests
from pathlib import Path
from datetime import datetime
from urllib.parse import quote_plus
import re

# Rate limiting: 20 companies per minute = 3 seconds per company
RATE_LIMIT_SECONDS = 3

class AdvancedCompanyEnricher:
    def __init__(self, input_csv, output_json, checkpoint_file='enrichment_checkpoint.json'):
        self.input_csv = input_csv
        self.output_json = output_json
        self.checkpoint_file = checkpoint_file
        self.processed_companies = []
        self.processed_count = 0
        self.session = requests.Session()
        self.session.headers.update({
            'User-Agent': 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36'
        })
        
        self.load_checkpoint()
    
    def load_checkpoint(self):
        """Load previously processed companies from checkpoint"""
        checkpoint_path = Path(self.checkpoint_file)
        if checkpoint_path.exists():
            try:
                with open(checkpoint_path, 'r', encoding='utf-8') as f:
                    checkpoint_data = json.load(f)
                    self.processed_companies = checkpoint_data.get('companies', [])
                    self.processed_count = len(self.processed_companies)
                    print(f"✓ Loaded checkpoint: {self.processed_count} companies already processed")
            except Exception as e:
                print(f"⚠ Error loading checkpoint: {e}")
    
    def save_checkpoint(self):
        """Save current progress to checkpoint file"""
        try:
            checkpoint_data = {
                'last_updated': datetime.now().isoformat(),
                'total_processed': len(self.processed_companies),
                'companies': self.processed_companies
            }
            with open(self.checkpoint_file, 'w', encoding='utf-8') as f:
                json.dump(checkpoint_data, f, indent=2, ensure_ascii=False)
        except Exception as e:
            print(f"⚠ Error saving checkpoint: {e}")
    
    def get_location_from_roc(self, roc_code):
        """Extract location from ROC code"""
        roc_map = {
            'ROC Mumbai': 'Mumbai, Maharashtra, India',
            'ROC Bangalore': 'Bangalore, Karnataka, India',
            'ROC Pune': 'Pune, Maharashtra, India',
            'ROC Ahmedabad': 'Ahmedabad, Gujarat, India'
        }
        return roc_map.get(roc_code, roc_code)
    
    def search_google(self, query, num_results=5):
        """
        Simple Google search using DuckDuckGo (no API key needed)
        Returns list of URLs
        """
        try:
            # Use DuckDuckGo HTML version for simple searching
            search_url = f"https://html.duckduckgo.com/html/?q={quote_plus(query)}"
            response = self.session.get(search_url, timeout=10)
            
            if response.status_code == 200:
                # Simple regex to extract URLs from results
                urls = re.findall(r'uddg=([^"&]+)', response.text)
                return [requests.utils.unquote(url) for url in urls[:num_results]]
            
        except Exception as e:
            print(f"  ⚠ Search error: {e}")
        
        return []
    
    def find_website(self, company_name, location):
        """Search for company website"""
        try:
            query = f"{company_name} {location} official website"
            results = self.search_google(query, num_results=3)
            
            if results:
                # Filter for likely official websites
                for url in results:
                    # Skip social media, directories, etc.
                    if any(domain in url.lower() for domain in ['linkedin', 'facebook', 'twitter', 'youtube', 'instagram']):
                        continue
                    if any(domain in url.lower() for domain in ['justdial', 'indiamart', 'sulekha', 'wikipedia']):
                        continue
                    
                    # This looks like it could be an official website
                    return url
            
        except Exception as e:
            print(f"  ⚠ Website search error: {e}")
        
        return None
    
    def find_linkedin(self, company_name, location):
        """Search for company LinkedIn page"""
        try:
            query = f"{company_name} {location} site:linkedin.com/company"
            results = self.search_google(query, num_results=3)
            
            for url in results:
                if 'linkedin.com/company' in url.lower():
                    return url
            
        except Exception as e:
            print(f"  ⚠ LinkedIn search error: {e}")
        
        return None
    
    def find_google_maps(self, company_name, location):
        """Generate Google Maps search link"""
        try:
            query = f"{company_name} {location}"
            maps_url = f"https://www.google.com/maps/search/{quote_plus(query)}"
            return maps_url
            
        except Exception as e:
            print(f"  ⚠ Google Maps error: {e}")
        
        return None
    
    def get_company_about(self, website_url):
        """Try to scrape company about information"""
        if not website_url:
            return None
        
        try:
            response = self.session.get(website_url, timeout=10, allow_redirects=True)
            if response.status_code == 200:
                # Simple extraction - look for meta description
                content = response.text.lower()
                
                # Look for meta description
                desc_match = re.search(r'<meta[^>]*name=["\']description["\'][^>]*content=["\'](.*?)["\']', content, re.IGNORECASE)
                if desc_match:
                    return desc_match.group(1)[:500]  # Limit to 500 chars
                
        except Exception as e:
            print(f"  ⚠ About scraping error: {e}")
        
        return None
    
    def check_glassdoor(self, company_name, location):
        """Check if company exists on Glassdoor"""
        try:
            query = f"{company_name} {location} site:glassdoor.com"
            results = self.search_google(query, num_results=3)
            
            for url in results:
                if 'glassdoor' in url.lower() and 'overview' in url.lower():
                    return {
                        'available': 'yes',
                        'url': url,
                        'rating': None  # Would need scraping to get actual rating
                    }
            
            return {'available': 'no', 'url': None, 'rating': None}
            
        except Exception as e:
            print(f"  ⚠ Glassdoor search error: {e}")
        
        return {'available': 'unknown', 'url': None, 'rating': None}
    
    def estimate_company_size(self, company_name, website, linkedin):
        """
        Estimate company size based on available information
        This is a simple heuristic - actual size would need API access
        """
        # This is placeholder logic
        # In production, you would:
        # 1. Check LinkedIn company page for employee count
        # 2. Check company website for "about us" information
        # 3. Use third-party APIs like Clearbit, Hunter.io, etc.
        
        return "Unknown"
    
    def search_company_details(self, company_name, location):
        """Search for company details online"""
        
        print(f"  → Searching for website...")
        website = self.find_website(company_name, location)
        if website:
            print(f"    ✓ Found: {website}")
        else:
            print(f"    ✗ Not found")
        
        print(f"  → Searching for LinkedIn...")
        linkedin = self.find_linkedin(company_name, location)
        if linkedin:
            print(f"    ✓ Found: {linkedin}")
        else:
            print(f"    ✗ Not found")
        
        print(f"  → Generating Google Maps link...")
        maps_link = self.find_google_maps(company_name, location)
        if maps_link:
            print(f"    ✓ Generated")
        
        print(f"  → Fetching company about info...")
        about_info = self.get_company_about(website) if website else None
        if about_info:
            print(f"    ✓ Found ({len(about_info)} chars)")
        else:
            print(f"    ✗ Not found")
        
        print(f"  → Checking Glassdoor...")
        glassdoor_data = self.check_glassdoor(company_name, location)
        print(f"    {'✓' if glassdoor_data['available'] == 'yes' else '✗'} Available: {glassdoor_data['available']}")
        
        company_size = self.estimate_company_size(company_name, website, linkedin)
        
        return {
            'website': website,
            'linkedin_page': linkedin,
            'google_maps_link': maps_link,
            'company_about': about_info,
            'company_size': company_size,
            'glassdoor_available': glassdoor_data['available'],
            'glassdoor_url': glassdoor_data['url'],
            'company_ratings': {
                'glassdoor_rating': glassdoor_data['rating'],
                'google_rating': None,
                'overall_rating': None
            },
            'search_query': f"{company_name} {location}",
            'enrichment_timestamp': datetime.now().isoformat(),
            'enrichment_status': 'completed'
        }
    
    def enrich_company(self, row):
        """Enrich a single company record"""
        company_name = row.get('CompanyName', '').strip()
        roc_code = row.get('CompanyROCcode', '').strip()
        location = self.get_location_from_roc(roc_code)
        
        print(f"\n{'='*80}")
        print(f"Processing: {company_name}")
        print(f"Location: {location}")
        print(f"{'='*80}")
        
        # Search for company details
        enriched_data = self.search_company_details(company_name, location)
        
        # Combine CSV data with enriched data
        company_record = {
            'cin': row.get('CIN', ''),
            'company_name': company_name,
            'roc_code': roc_code,
            'location': location,
            'company_category': row.get('CompanyCategory', ''),
            'company_sub_category': row.get('CompanySubCategory', ''),
            'company_class': row.get('CompanyClass', ''),
            'authorized_capital': row.get('AuthorizedCapital', ''),
            'paidup_capital': row.get('PaidupCapital', ''),
            'registration_date': row.get('CompanyRegistrationdate_date', ''),
            'registered_office_address': row.get('Registered_Office_Address', ''),
            'listing_status': row.get('Listingstatus', ''),
            'company_status': row.get('CompanyStatus', ''),
            'company_state_code': row.get('CompanyStateCode', ''),
            'indian_foreign': row.get('CompanyIndian/Foreign Company', ''),
            'nic_code': row.get('nic_code', ''),
            'industrial_classification': row.get('CompanyIndustrialClassification', ''),
            'enrichment': enriched_data
        }
        
        return company_record
    
    def process_companies(self, limit=None, start_from=0):
        """Process companies from CSV and enrich their data"""
        
        print(f"\n{'='*80}")
        print("ADVANCED COMPANY DATA ENRICHMENT")
        print(f"{'='*80}")
        print(f"Input CSV: {self.input_csv}")
        print(f"Output JSON: {self.output_json}")
        print(f"Rate limit: 20 companies/min (3 sec per company)")
        print(f"Starting from record: {start_from}")
        if limit:
            print(f"Processing limit: {limit} companies")
        print(f"{'='*80}\n")
        
        processed_in_session = 0
        skipped = 0
        
        try:
            with open(self.input_csv, 'r', encoding='utf-8') as csvfile:
                reader = csv.DictReader(csvfile)
                
                for idx, row in enumerate(reader):
                    if idx < start_from + self.processed_count:
                        skipped += 1
                        continue
                    
                    if limit and processed_in_session >= limit:
                        print(f"\n\n✓ Reached processing limit of {limit} companies")
                        break
                    
                    start_time = time.time()
                    
                    try:
                        company_record = self.enrich_company(row)
                        self.processed_companies.append(company_record)
                        processed_in_session += 1
                        
                        print(f"\n✓ Completed ({processed_in_session}/{limit if limit else '∞'})")
                        
                        if processed_in_session % 10 == 0:
                            self.save_checkpoint()
                            self.save_final_output()
                            print(f"\n[💾 Checkpoint saved: {len(self.processed_companies)} total companies]")
                        
                    except Exception as e:
                        print(f"\n✗ Error processing company: {e}")
                        continue
                    
                    elapsed = time.time() - start_time
                    if elapsed < RATE_LIMIT_SECONDS:
                        sleep_time = RATE_LIMIT_SECONDS - elapsed
                        print(f"\n⏳ Rate limit: waiting {sleep_time:.2f}s...")
                        time.sleep(sleep_time)
        
        except KeyboardInterrupt:
            print("\n\n⚠ Interrupted by user - saving progress...")
        
        except Exception as e:
            print(f"\n\n✗ Error reading CSV: {e}")
        
        finally:
            self.save_final_output()
            print(f"\n\n{'='*80}")
            print(f"ENRICHMENT SUMMARY")
            print(f"{'='*80}")
            print(f"Total processed (all time): {len(self.processed_companies)}")
            print(f"Processed in this session: {processed_in_session}")
            print(f"Skipped: {skipped}")
            print(f"Output saved to: {self.output_json}")
            print(f"Checkpoint saved to: {self.checkpoint_file}")
            print(f"{'='*80}\n")
    
    def save_final_output(self):
        """Save enriched data to JSON file"""
        try:
            output_data = {
                'metadata': {
                    'total_companies': len(self.processed_companies),
                    'last_updated': datetime.now().isoformat(),
                    'source_csv': self.input_csv,
                    'rate_limit': '20 companies per minute'
                },
                'companies': self.processed_companies
            }
            
            with open(self.output_json, 'w', encoding='utf-8') as f:
                json.dump(output_data, f, indent=2, ensure_ascii=False)
            
            self.save_checkpoint()
            
        except Exception as e:
            print(f"✗ Error saving output: {e}")


def main():
    input_csv = '../data/filtered_companies.csv'
    output_json = '../data/enriched_companies.json'
    checkpoint_file = '../data/enrichment_checkpoint.json'
    
    enricher = AdvancedCompanyEnricher(input_csv, output_json, checkpoint_file)
    
    print("\n" + "="*80)
    print("COMPANY DATA ENRICHMENT TOOL - ADVANCED VERSION")
    print("="*80)
    print("\nThis tool searches online for:")
    print("  1. Company Website")
    print("  2. LinkedIn Page")
    print("  3. Google Maps Location")
    print("  4. Company About Information")
    print("  5. Company Size (estimated)")
    print("  6. Glassdoor Availability")
    print("  7. Company Ratings")
    print("\nFeatures:")
    print("  • Rate limited to 20 companies per minute")
    print("  • Auto-saves progress every 10 companies")
    print("  • Resume support (can stop and restart anytime)")
    print("  • Uses DuckDuckGo for searching (no API key needed)")
    print("\nNote: For production use, consider implementing:")
    print("  - Google Custom Search API (better results)")
    print("  - LinkedIn API (official access)")
    print("  - Clearbit/Hunter.io (company data APIs)")
    print("="*80)
    
    try:
        batch_size = input("\nHow many companies to process? (default: 20): ").strip()
        batch_size = int(batch_size) if batch_size else 20
    except ValueError:
        batch_size = 20
    
    print(f"\n🚀 Starting enrichment of {batch_size} companies...")
    enricher.process_companies(limit=batch_size)


if __name__ == "__main__":
    main()
