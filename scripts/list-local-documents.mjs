// One-off script to list any non-UUID / local- document records (does not auto-delete)
// Usage: node scripts/list-local-documents.mjs

import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !key) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(url, key, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const { data, error } = await supabase
  .from('documents')
  .select('id, user_id, name, created_at')
  .order('created_at', { ascending: false });

if (error) {
  console.error('Query error:', error.message);
  process.exit(1);
}

const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const invalid = (data || []).filter((row) => !uuidRegex.test(String(row.id)));

console.log(`Total documents: ${(data || []).length}, Non-UUID/local- rows: ${invalid.length}`);
for (const row of invalid) {
  console.log(row);
}
