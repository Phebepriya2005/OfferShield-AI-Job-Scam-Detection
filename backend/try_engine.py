"""Quick manual demo of the rule engine (no Django needed).

Run from the backend folder:  python try_engine.py
Edit the SAMPLES below to try your own postings.
"""

import sys

from analysis.rules_engine import analyze_posting

sys.stdout.reconfigure(encoding="utf-8")

SAMPLES = {
    "Suspicious posting": {
        "job_title": "Work From Home Data Entry",
        "company_name": "Global Jobs Hub",
        "description": (
            "URGENT HIRING!!! Earn Rs 5000 per day from home. 100% job guarantee. "
            "No interview required. Pay Rs 1500 registration fee to confirm your seat. "
            "Send your Aadhaar and bank account details on WhatsApp. Limited seats, hurry!"
        ),
        "salary": "Rs 150000 per month",
        "experience": "Freshers",
        "application_url": "http://bit.ly/globaljobs",
        "contact_email": "globaljobshub@gmail.com",
        "fee_info": "Rs 1500",
    },
    "Ordinary posting": {
        "job_title": "Junior Python Developer",
        "company_name": "Acme Software Pvt Ltd",
        "description": (
            "Acme Software is hiring a Junior Python Developer for its Bengaluru office. "
            "You will build and test REST APIs with Django and PostgreSQL, review code with "
            "senior engineers, and take part in sprint planning. Requirements: a B.E/B.Tech "
            "degree, solid Python fundamentals, and familiarity with Git. The hiring process "
            "has a coding round and two interviews. Apply through our careers page."
        ),
        "salary": "Rs 4 to 6 LPA",
        "experience": "0-1 years",
        "application_url": "https://acme.example/careers",
        "contact_email": "careers@acme.example",
    },
}

for name, data in SAMPLES.items():
    result = analyze_posting(data)
    print("=" * 70)
    print(f"{name}: {result.risk_score}/100 - {result.risk_label} "
          f"(confidence: {result.confidence})")
    print(result.explanation)
    if result.findings:
        print("\nWarning signs:")
        for finding in result.findings:
            print(f"  [{finding.severity:6}] +{finding.points:<3} {finding.message}")
    print("\nRecommendations:")
    for text in result.recommendations:
        print(f"  - {text}")
    print()