import csv
import json
import time
import requests
from pathlib import Path
from datetime import datetime
import re

# Rate limiting: 20 companies per minute = 3 seconds per company
RATE_LIMIT_SECONDS = 3

class CompanyDataEnricher:
    def __init__(self, input_csv, output_json, checkpoint_file='enrichment_checkpoint.json'):
        self.input_csv = input_csv
        self.output_json = output_json
        self.checkpoint_file = checkpoint_file
        self.processed_companies = []
        self.processed_count = 0
        
        # Load checkpoint if exists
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
                    print(f"Loaded checkpoint: {self.processed_count} companies already processed")
            except Exception as e:
                print(f"Error loading checkpoint: {e}")
    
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
            print(f"Error saving checkpoint: {e}")
    
    def get_location_from_roc(self, roc_code):
        """Extract location from ROC code"""
        roc_map = {
            'ROC Mumbai': 'Mumbai, Maharashtra',
            'ROC Bangalore': 'Bangalore, Karnataka',
            'ROC Pune': 'Pune, Maharashtra',
            'ROC Ahmedabad': 'Ahmedabad, Gujarat'
        }
        return roc_map.get(roc_code, roc_code)
    
    def search_company_details(self, company_name, location):
        """
        Search for company details online
        This is a placeholder that demonstrates the structure.
        In production, you would integrate with:
        - Google Custom Search API
        - LinkedIn API
        - Web scraping libraries (BeautifulSoup, Selenium)
        - Glassdoor API or scraping
        """
        
        # For demonstration, returning structured empty data
        # In production, implement actual search logic here
        company_details = {
            'website': None,
            'linkedin_page': None,
            'google_maps_link': None,
            'company_about': None,
            'company_size': None,
            'glassdoor_available': 'unknown',
            'company_ratings': {
                'glassdoor_rating': None,
                'google_rating': None,
                'overall_rating': None
            },
            'search_query': f"{company_name} {location}",
            'enrichment_timestamp': datetime.now().isoformat(),
            'enrichment_status': 'pending'  # pending, completed, failed
        }
        
        # TODO: Implement actual search logic
        # Example structure for implementation:
        
        # 1. Search for company website
        # website = self.search_website(company_name, location)
        # company_details['website'] = website
        
        # 2. Search for LinkedIn page
        # linkedin = self.search_linkedin(company_name, location)
        # company_details['linkedin_page'] = linkedin
        
        # 3. Search for Google Maps location
        # maps_link = self.search_google_maps(company_name, location)
        # company_details['google_maps_link'] = maps_link
        
        # 4. Scrape company information
        # if website:
        #     about_info = self.scrape_about_info(website)
        #     company_details['company_about'] = about_info
        
        # 5. Check Glassdoor
        # glassdoor_data = self.search_glassdoor(company_name, location)
        # company_details['glassdoor_available'] = glassdoor_data['available']
        # company_details['company_ratings']['glassdoor_rating'] = glassdoor_data['rating']
        
        return company_details
    
    def enrich_company(self, row):
        """Enrich a single company record"""
        company_name = row.get('CompanyName', '').strip()
        roc_code = row.get('CompanyROCcode', '').strip()
        location = self.get_location_from_roc(roc_code)
        
        print(f"\nProcessing: {company_name}")
        print(f"Location: {location}")
        
        # Search for company details
        enriched_data = self.search_company_details(company_name, location)
        
        # Combine CSV data with enriched data
        company_record = {
            # Original CSV data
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
            
            # Enriched data
            'enrichment': enriched_data
        }
        
        return company_record
    
    def process_companies(self, limit=None, start_from=0):
        """Process companies from CSV and enrich their data"""
        
        print(f"\nStarting enrichment process...")
        print(f"Input CSV: {self.input_csv}")
        print(f"Output JSON: {self.output_json}")
        print(f"Rate limit: 20 companies per minute (3 seconds per company)")
        print(f"Starting from record: {start_from}")
        if limit:
            print(f"Processing limit: {limit} companies")
        print("\n" + "="*80 + "\n")
        
        processed_in_session = 0
        skipped = 0
        
        try:
            with open(self.input_csv, 'r', encoding='utf-8') as csvfile:
                reader = csv.DictReader(csvfile)
                
                for idx, row in enumerate(reader):
                    # Skip already processed or records before start_from
                    if idx < start_from + self.processed_count:
                        skipped += 1
                        continue
                    
                    # Check limit
                    if limit and processed_in_session >= limit:
                        print(f"\n\nReached processing limit of {limit} companies")
                        break
                    
                    # Start timing for rate limiting
                    start_time = time.time()
                    
                    # Enrich company data
                    try:
                        company_record = self.enrich_company(row)
                        self.processed_companies.append(company_record)
                        processed_in_session += 1
                        
                        print(f"✓ Completed ({processed_in_session}/{limit if limit else '∞'})")
                        
                        # Save checkpoint every 10 companies
                        if processed_in_session % 10 == 0:
                            self.save_checkpoint()
                            print(f"\n[Checkpoint saved: {len(self.processed_companies)} total companies]")
                        
                    except Exception as e:
                        print(f"✗ Error processing company: {e}")
                        continue
                    
                    # Rate limiting
                    elapsed = time.time() - start_time
                    if elapsed < RATE_LIMIT_SECONDS:
                        sleep_time = RATE_LIMIT_SECONDS - elapsed
                        print(f"Waiting {sleep_time:.2f}s (rate limit)...")
                        time.sleep(sleep_time)
        
        except KeyboardInterrupt:
            print("\n\n[Interrupted by user]")
        
        except Exception as e:
            print(f"\n\nError reading CSV: {e}")
        
        finally:
            # Save final results
            self.save_final_output()
            print(f"\n\n" + "="*80)
            print(f"ENRICHMENT SUMMARY")
            print("="*80)
            print(f"Total processed (all time): {len(self.processed_companies)}")
            print(f"Processed in this session: {processed_in_session}")
            print(f"Skipped: {skipped}")
            print(f"Output saved to: {self.output_json}")
            print(f"Checkpoint saved to: {self.checkpoint_file}")
            print("="*80)
    
    def save_final_output(self):
        """Save enriched data to JSON file"""
        try:
            output_data = {
                'metadata': {
                    'total_companies': len(self.processed_companies),
                    'last_updated': datetime.now().isoformat(),
                    'source_csv': self.input_csv
                },
                'companies': self.processed_companies
            }
            
            with open(self.output_json, 'w', encoding='utf-8') as f:
                json.dump(output_data, f, indent=2, ensure_ascii=False)
            
            # Also save checkpoint
            self.save_checkpoint()
            
        except Exception as e:
            print(f"Error saving output: {e}")


def main():
    """Main execution function"""
    
    # Configuration
    input_csv = '../data/filtered_companies.csv'
    output_json = '../data/enriched_companies.json'
    checkpoint_file = '../data/enrichment_checkpoint.json'
    
    # Initialize enricher
    enricher = CompanyDataEnricher(input_csv, output_json, checkpoint_file)
    
    # Process companies
    # Start with a small batch for testing
    print("\n" + "="*80)
    print("COMPANY DATA ENRICHMENT TOOL")
    print("="*80)
    print("\nThis tool will search online for company details and enrich the CSV data.")
    print("\nIMPORTANT NOTES:")
    print("1. This is a DEMO version with placeholder search logic")
    print("2. To make it functional, you need to implement actual search mechanisms:")
    print("   - Google Custom Search API for website/general search")
    print("   - LinkedIn API or scraping for LinkedIn pages")
    print("   - Google Maps API for location links")
    print("   - Web scraping for company about info")
    print("   - Glassdoor API/scraping for ratings")
    print("3. Rate limited to 20 companies per minute (3 seconds per company)")
    print("4. Progress is saved every 10 companies")
    print("5. You can stop and resume anytime (checkpoint system)")
    print("\n" + "="*80)
    
    # Ask user for batch size
    try:
        batch_size = input("\nHow many companies to process in this batch? (default: 20): ").strip()
        batch_size = int(batch_size) if batch_size else 20
    except ValueError:
        batch_size = 20
    
    print(f"\nProcessing {batch_size} companies...")
    
    # Start processing
    enricher.process_companies(limit=batch_size)


if __name__ == "__main__":
    main()
