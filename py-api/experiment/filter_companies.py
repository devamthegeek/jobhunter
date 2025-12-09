import csv
import glob
from pathlib import Path

# Define the headers
headers = [
    'CIN',
    'CompanyName',
    'CompanyROCcode',
    'CompanyCategory',
    'CompanySubCategory',
    'CompanyClass',
    'AuthorizedCapital',
    'PaidupCapital',
    'CompanyRegistrationdate_date',
    'Registered_Office_Address',
    'Listingstatus',
    'CompanyStatus',
    'CompanyStateCode',
    'CompanyIndian/Foreign Company',
    'nic_code',
    'CompanyIndustrialClassification'    
]

# Define the allowed company types
ALLOWED_COMPANY_TYPES = {
    'Business Services',
    'Community, personal and Social Services',
    'Trading',
    'Construction',
    'Finance',
    'Agriculture and Allied Activities',
    'Transport, storage and Communications',
    'Real Estate and Renting',
    'Others'
}

# Define the allowed ROC codes
ALLOWED_ROC_CODES = {
    'ROC Mumbai',
    'ROC Bangalore',
    'ROC Ahmedabad',
    'ROC Pune'
}

def filter_companies():
    """Filter companies based on specified types and ROC codes"""
    
    # Get all CSV files in the companies directory
    csv_files = glob.glob('../data/companies/*.csv')
    
    filtered_rows = []
    stats = {
        'total_processed': 0,
        'filtered_count': 0,
        'by_type': {},
        'by_roc': {}
    }
    
    # Process each CSV file
    for csv_file in csv_files:
        print(f"Processing: {csv_file}")
        try:
            with open(csv_file, 'r', encoding='utf-8') as file:
                csv_reader = csv.DictReader(file)
                
                for row in csv_reader:
                    stats['total_processed'] += 1
                    
                    # Get the values
                    company_type = row.get('CompanyIndustrialClassification', '').strip()
                    roc_code = row.get('CompanyROCcode', '').strip()
                    
                    # Check if both criteria match
                    if company_type in ALLOWED_COMPANY_TYPES and roc_code in ALLOWED_ROC_CODES:
                        filtered_rows.append(row)
                        stats['filtered_count'] += 1
                        
                        # Track statistics
                        stats['by_type'][company_type] = stats['by_type'].get(company_type, 0) + 1
                        stats['by_roc'][roc_code] = stats['by_roc'].get(roc_code, 0) + 1
        
        except Exception as e:
            print(f"Error processing {csv_file}: {e}")
    
    return filtered_rows, stats

def save_filtered_data(filtered_rows, stats):
    """Save filtered data to a new CSV file"""
    
    output_file = '../data/filtered_companies.csv'
    
    # Write filtered data
    with open(output_file, 'w', encoding='utf-8', newline='') as file:
        writer = csv.DictWriter(file, fieldnames=headers)
        writer.writeheader()
        writer.writerows(filtered_rows)
    
    print(f"\nFiltered data saved to: {output_file}")
    return output_file

def print_statistics(stats):
    """Print filtering statistics"""
    
    print("\n" + "="*80)
    print("FILTERING STATISTICS")
    print("="*80)
    
    print(f"\nTotal companies processed: {stats['total_processed']:,}")
    print(f"Companies matching criteria: {stats['filtered_count']:,}")
    percentage = (stats['filtered_count'] / stats['total_processed']) * 100 if stats['total_processed'] > 0 else 0
    print(f"Percentage filtered: {percentage:.2f}%")
    
    print("\n" + "-"*80)
    print("BREAKDOWN BY COMPANY TYPE:")
    print("-"*80)
    sorted_types = sorted(stats['by_type'].items(), key=lambda x: -x[1])
    for company_type, count in sorted_types:
        pct = (count / stats['filtered_count']) * 100
        print(f"{company_type}: {count:,} ({pct:.2f}%)")
    
    print("\n" + "-"*80)
    print("BREAKDOWN BY ROC CODE:")
    print("-"*80)
    sorted_rocs = sorted(stats['by_roc'].items(), key=lambda x: -x[1])
    for roc_code, count in sorted_rocs:
        pct = (count / stats['filtered_count']) * 100
        print(f"{roc_code}: {count:,} ({pct:.2f}%)")
    
    # Save statistics to file
    stats_file = '../data/filtering_statistics.txt'
    with open(stats_file, 'w', encoding='utf-8') as f:
        f.write("FILTERING STATISTICS\n")
        f.write("="*80 + "\n\n")
        f.write(f"Total companies processed: {stats['total_processed']:,}\n")
        f.write(f"Companies matching criteria: {stats['filtered_count']:,}\n")
        f.write(f"Percentage filtered: {percentage:.2f}%\n\n")
        
        f.write("BREAKDOWN BY COMPANY TYPE:\n")
        f.write("-"*80 + "\n")
        for company_type, count in sorted_types:
            pct = (count / stats['filtered_count']) * 100
            f.write(f"{company_type}: {count:,} ({pct:.2f}%)\n")
        
        f.write("\nBREAKDOWN BY ROC CODE:\n")
        f.write("-"*80 + "\n")
        for roc_code, count in sorted_rocs:
            pct = (count / stats['filtered_count']) * 100
            f.write(f"{roc_code}: {count:,} ({pct:.2f}%)\n")
    
    print(f"\nStatistics saved to: {stats_file}")

if __name__ == "__main__":
    print("Filtering companies based on specified criteria...\n")
    print(f"Allowed Company Types: {len(ALLOWED_COMPANY_TYPES)}")
    for ct in sorted(ALLOWED_COMPANY_TYPES):
        print(f"  - {ct}")
    
    print(f"\nAllowed ROC Codes: {len(ALLOWED_ROC_CODES)}")
    for roc in sorted(ALLOWED_ROC_CODES):
        print(f"  - {roc}")
    
    print("\n" + "="*80 + "\n")
    
    # Filter companies
    filtered_rows, stats = filter_companies()
    
    # Save filtered data
    save_filtered_data(filtered_rows, stats)
    
    # Print statistics
    print_statistics(stats)
    
    print("\n" + "="*80)
    print("FILTERING COMPLETE!")
    print("="*80)
