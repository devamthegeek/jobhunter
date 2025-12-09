import csv
import glob
from pathlib import Path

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

def extract_unique_company_types():
    """Extract all unique company types from CSV files in data/companies/"""
    
    # Get all CSV files in the companies directory
    csv_files = glob.glob('../data/companies/*.csv')
    
    # Dictionary to store company types with their counts
    type_counts = {}
    
    # Process each CSV file
    for csv_file in csv_files:
        print(f"Processing: {csv_file}")
        try:
            with open(csv_file, 'r', encoding='utf-8') as file:
                csv_reader = csv.DictReader(file)
                
                for row in csv_reader:
                    # Get the CompanyROCcode value
                    company_type = row.get('CompanyROCcode', '').strip()
                    
                    # Count non-empty values
                    if company_type:
                        type_counts[company_type] = type_counts.get(company_type, 0) + 1
        
        except Exception as e:
            print(f"Error processing {csv_file}: {e}")
    
    return type_counts

if __name__ == "__main__":
    print("Extracting unique company types from CSV files...\n")
    
    type_counts = extract_unique_company_types()
    
    # Sort by count (descending) then by name
    sorted_types = sorted(type_counts.items(), key=lambda x: (-x[1], x[0]))
    
    total_companies = sum(type_counts.values())
    
    print(f"\nFound {len(type_counts)} unique company types:")
    print(f"Total companies: {total_companies:,}\n")
    
    for i, (company_type, count) in enumerate(sorted_types, 1):
        percentage = (count / total_companies) * 100
        print(f"{i}. {company_type}: {count:,} ({percentage:.2f}%)")
    
    # Save to a file
    output_file = '../data/unique_company_types.txt'
    with open(output_file, 'w', encoding='utf-8') as f:
        f.write(f"Total companies: {total_companies:,}\n\n")
        for company_type, count in sorted_types:
            percentage = (count / total_companies) * 100
            f.write(f"{company_type}: {count:,} ({percentage:.2f}%)\n")
    
    print(f"\nUnique company types with counts saved to: {output_file}")

##
#
# 1. Business Services: 242,955 (26.86%)
# 2. Community, personal and Social Services: 122,213 (13.51%)
# 3. Trading: 103,266 (11.42%)
# 4. Construction: 60,577 (6.70%)
# 5. Finance: 48,607 (5.37%)
# 6. Agriculture and Allied Activities: 41,041 (4.54%)
# 7. Transport, storage and Communications: 31,978 (3.53%)
# 8. Real Estate and Renting: 29,988 (3.31%)
# 9. Others: 5,141 (0.57%)
##