import dns from 'node:dns';
import { VERIFIED_PRACTICE_RESOURCES, filterLiveResources } from '../lib/practice/resourcesCatalog.ts';

dns.setDefaultResultOrder('ipv4first');

async function main() {
  console.log(`Checking ${VERIFIED_PRACTICE_RESOURCES.length} cataloged practice resources...`);
  const { active, dropped } = await filterLiveResources(VERIFIED_PRACTICE_RESOURCES);

  for (const item of active) {
    console.log(`PASS [200] (${item.scope}:${item.scopeId}) ${item.url}`);
  }
  for (const dead of dropped) {
    console.log(`DROPPED [${dead.status}] ${dead.url}`);
  }

  console.log(`\nSummary: ${active.length}/${VERIFIED_PRACTICE_RESOURCES.length} live (${dropped.length} dropped).`);
  if (dropped.length > 0) {
    process.exitCode = 1;
  }
}

main();
