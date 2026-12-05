# Google Apps Script Setup

## Step 1: Create Google Sheet

1. Create a new Google Sheet
2. Name it "I-Si Email Subscriptions"
3. Rename Sheet1 to "Subscriptions"
4. Add headers in row 1:
   - A1: id
   - B1: email
   - C1: lat
   - D1: lon
   - E1: location
   - F1: eventTypes
   - G1: minSeverity
   - H1: frequency
   - I1: digestTime
   - J1: isActive
   - K1: createdAt
   - L1: lastNotified
   - M1: verifiedAt
   - N1: unsubscribeToken

## Step 2: Create Apps Script Project

1. In your Google Sheet, go to Extensions > Apps Script
2. Delete the default code
3. Copy the entire content of `Code.gs` and paste it
4. At the top, replace `YOUR_GOOGLE_SHEET_ID` with your actual Sheet ID
   - Find it in the URL: `https://docs.google.com/spreadsheets/d/[SHEET_ID]/edit`

## Authorized service access

Set the script property GOOGLE_SHEETS_SHARED_SECRET in Apps Script project settings. Set the same confidential value and the deployment URL (GOOGLE_SHEETS_SCRIPT_URL) only in the Next.js server environment. Use a randomly generated secret of at least 32 bytes.

An authorized operator must update the Apps Script deployment before using this adapter. The server sends authenticated POST requests for reads and writes. Browser GET requests return an error. Keep the Sheet private. PostgreSQL is used when the script URL is absent.
