# TCF migration kit — authorized question bank import

This package has two components:
- A Playwright migration tool that reads the existing TCF Trainer's authenticated learning screens and downloads the media linked there.
- French Practice Studio, a distinct, local-first practice application that uses the imported JSON and media.

**The actual source dataset is NOT bundled.** The source settings offer a progress backup and an offline download (~400 MB), but the former contains only progress and the latter stores its files inside the source site's browser. The ChatGPT execution environment cannot directly perform the full browser/network export. Run the tool on your own Mac/PC with authorized access. The selectors were mapped against a live source session; full live migration has not been executed end-to-end here. The kit does not use invented questions.

## Mac / Windows (Node.js 20+)

1. Extract this zip and open its folder in VS Code.
2. In Terminal, run:

```sh
npm install
npx playwright install chromium
```

3. First verify one test:

```sh
npm run extract -- --mode CO --from 1 --to 1 --headed
```

   A Chromium window opens. Enter the site password yourself and choose "Continue without an account." The program captures guest authorization in memory, then opens temporary fresh guest contexts to avoid cross-test progress affecting which questions appear. It doesn't retain your password or any authentication cookies on disk. A single-test run intentionally returns an incomplete audit (exit status 2), since the expected full bank is 3,354 entries.

4. After verifying the pilot, run the complete migration:

```sh
npm run extract
npm run validate
npm start
```

   Re-enter the password in the new guest browser when asked. Open http://localhost:4173 in your browser. Already-complete records are reused on subsequent runs. Press Ctrl+C to stop after the current record; retry the same command to resume. Use `--headed` if you prefer to see the active worker. The default delay between question pages is 250 ms. Follow site rate limits and any additional owner restrictions; increase the delay using `--delay 1000` as necessary. The tool stops on source navigation failures rather than retrying indefinitely.

For just Reading use `npm run extract -- --mode CE`. For a narrower range use `--from 1 --to 5`. Do not substitute a different website.

## Data and validation

Each expected ID is skill/test/question (for example CO-01-01). The catalog showed 43 tests of 39 entries per skill: **1,677 CO + 1,677 CE = 3,354**. Duplicated question text across tests is not deduplicated because choices and order may differ. Media files are deduplicated by SHA-256 digest.

The output files:
- `web/data/questions.json`: combined export (question, original answer choice ordering, key, CEFR level, points, transcript, passage, French and English explanation sections, media references, repeated-question references).
- `web/data/records/`: one resumable checkpoint JSON per question.
- `web/data/audit.json`: expected, imported, missing and invalid entries, missing media, and whether the migration is complete.
- `web/media/`: downloaded source assets.

The import preserves rendered content; if a question or explanation cannot be read, linked assets are missing, or the source changes UI, the audit reports the record. Do not claim a full migration until validation shows **complete: true**. Visually inspect a sample, including image-based listening choices, both explanation languages, and repeated questions with different option orders. A successful presence audit does not prove verbatim accuracy of every field.

The app supports overview, filtering by level/test, learning with answer explanations, flashcards, timed practice, local notes, saved questions, mistakes and a daily study goal. It shows practice points based on imported weights, not official NCLC certification. Progress stays in local browser storage. It does not copy user accounts or server-side functionality.

Use the data only within the copying permission granted by the owner. Keep the data, media and app private unless the owner separately authorizes distribution. Do not push them to a public repository; the `.gitignore` intentionally excludes downloaded data and media. If the owner can supply a full source export or repository, that is the preferred way to transfer the entire dataset exactly.

## Host the app data in Cloudflare R2

The GitHub Pages workflow publishes the app code only. To serve the locally generated question bank and media from R2:

1. Create a standard R2 bucket and enable public access. Use its `r2.dev` URL for initial testing; Cloudflare recommends a custom domain for production.
2. Create R2 S3 API credentials scoped to this bucket. Install and configure AWS CLI v2 locally, then set `R2_ACCOUNT_ID`, `R2_BUCKET`, `AWS_ACCESS_KEY_ID`, and `AWS_SECRET_ACCESS_KEY` in your shell. Never commit or share the credentials.
3. Run `npm run r2:upload`. This uploads `web/media/`, `web/data/questions.json`, and `web/data/audit.json`.
4. In the bucket's **Settings → CORS Policy**, add this policy:

   ```json
   [
     {
       "AllowedOrigins": ["https://aelbehairy.github.io", "http://localhost:4173"],
       "AllowedMethods": ["GET", "HEAD"],
       "AllowedHeaders": ["*"],
       "ExposeHeaders": ["ETag"],
       "MaxAgeSeconds": 3600
     }
   ]
   ```

5. Set the `asset-base-url` meta tag in `web/index.html` to the bucket's public base URL, for example `https://pub-<bucket-id>.r2.dev`. Keep the trailing slash optional.
6. Commit and push the app change so the Pages workflow redeploys. The question and media files stay in R2, not in GitHub.

The bucket must be publicly readable for this public static app to load the files. The upload script does not enable public access or configure CORS; do those in the Cloudflare dashboard. Only publish content you have permission to distribute.
