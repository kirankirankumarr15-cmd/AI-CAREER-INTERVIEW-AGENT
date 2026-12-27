/**
 * One-off read-only review script to list existing duplicate application_records.
 * Does NOT auto-delete any rows.
 *
 * Usage:
 *   node scripts/list-duplicate-applications.mjs
 */
import path from 'path';
import fs from 'fs';
import { DatabaseSync } from 'node:sqlite';

const dbPath = process.env.DATABASE_PATH
  ? path.resolve(process.cwd(), process.env.DATABASE_PATH)
  : path.join(process.cwd(), 'data', 'careerpilot.db');

if (!fs.existsSync(dbPath)) {
  console.log(`No SQLite database found at ${dbPath}. Nothing to inspect.`);
  process.exit(0);
}

const db = new DatabaseSync(dbPath);

const byJobId = db
  .prepare(
    `SELECT user_id, job_id, COUNT(*) AS duplicate_count,
            GROUP_CONCAT(id || ' [' || status || ' @ ' || created_at || ']', ' | ') AS rows
     FROM application_records
     WHERE job_id IS NOT NULL AND job_id != ''
     GROUP BY user_id, job_id
     HAVING COUNT(*) > 1
     ORDER BY duplicate_count DESC`
  )
  .all();

const byCompanyTitle = db
  .prepare(
    `SELECT user_id, LOWER(company) AS company_key, LOWER(job_title) AS title_key,
            COUNT(*) AS duplicate_count,
            GROUP_CONCAT(id || ' [' || status || ' @ ' || created_at || ']', ' | ') AS rows
     FROM application_records
     GROUP BY user_id, LOWER(company), LOWER(job_title)
     HAVING COUNT(*) > 1
     ORDER BY duplicate_count DESC`
  )
  .all();

console.log('=== Duplicate application_records by (user_id, job_id) ===');
if (byJobId.length === 0) {
  console.log('None found.');
} else {
  console.table(byJobId);
}

console.log('\n=== Duplicate application_records by (user_id, company, job_title) ===');
if (byCompanyTitle.length === 0) {
  console.log('None found.');
} else {
  console.table(byCompanyTitle);
}
