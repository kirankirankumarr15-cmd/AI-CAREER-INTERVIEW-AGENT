// Seed script for public.gd_topics (with optional Gemini enrichment via --generate)
// Usage: node scripts/seed-gd-topics.mjs [--generate]

import { createClient } from '@supabase/supabase-js';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
if (!url || !key) {
  console.error('Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const { GD_TOPICS_CATALOG } = await import('../lib/gd/topicsCatalog.ts');
const admin = createClient(url, key, { auth: { autoRefreshToken: false, persistSession: false } });

const useGemini = process.argv.includes('--generate') && Boolean(process.env.GEMINI_API_KEY);
let seeded = 0;

for (const topic of GD_TOPICS_CATALOG) {
  let keyAngles = topic.key_angles;
  let sampleFacts = topic.sample_facts;
  let aiGenerated = false;

  if (useGemini) {
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(process.env.GEMINI_API_KEY)}`,
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [
              {
                role: 'user',
                parts: [
                  {
                    text: `Generate JSON for GD topic "${topic.title}" (${topic.category}): {"key_angles": ["4-5 short angles"], "sample_facts": ["3 short verifiable facts or metrics"]}`,
                  },
                ],
              },
            ],
            generationConfig: { temperature: 0.3, responseMimeType: 'application/json' },
          }),
        }
      );
      if (res.ok) {
        const json = await res.json();
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text) {
          const parsed = JSON.parse(text);
          if (Array.isArray(parsed.key_angles) && parsed.key_angles.length >= 3) {
            keyAngles = parsed.key_angles.slice(0, 5);
            aiGenerated = true;
          }
          if (Array.isArray(parsed.sample_facts) && parsed.sample_facts.length >= 2) {
            sampleFacts = parsed.sample_facts.slice(0, 3);
            aiGenerated = true;
          }
        }
      }
    } catch {
      // keep static fallback angles/facts
    }
  }

  const { error } = await admin.from('gd_topics').upsert(
    {
      title: topic.title,
      category: topic.category,
      difficulty: topic.difficulty,
      stance_a_label: topic.stance_a_label,
      stance_b_label: topic.stance_b_label,
      key_angles: keyAngles,
      sample_facts: sampleFacts,
      ai_generated: aiGenerated,
      is_active: true,
    },
    { onConflict: 'title' }
  );

  if (!error) seeded += 1;
}

console.log(`Seeded ${seeded}/${GD_TOPICS_CATALOG.length} GD topics.`);
