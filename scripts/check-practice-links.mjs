// Run: node scripts/check-practice-links.mjs
const RESOURCE_URLS = [
  'https://developer.mozilla.org/en-US/docs/Glossary/Semantics',
  'https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_flexible_box_layout/Basic_concepts_of_flexbox',
  'https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_grid_layout/Basic_concepts_of_grid_layout',
  'https://web.dev/learn/design',
  'https://www.w3.org/WAI/fundamentals/accessibility-intro/',
  'https://javascript.info/closure',
  'https://javascript.info/async-await',
  'https://developer.mozilla.org/en-US/docs/Web/API/EventTarget/addEventListener',
  'https://web.dev/articles/critical-rendering-path',
  'https://react.dev/learn/render-and-commit',
  'https://react.dev/reference/react/useEffect',
  'https://www.typescriptlang.org/docs/handbook/2/basic-types.html',
  'https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Forms/Form_validation',
  'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch',
  'https://git-scm.com/docs/git-rebase',
];

async function main() {
  let ok = 0;
  let failed = 0;
  for (const url of RESOURCE_URLS) {
    try {
      const res = await fetch(url, { method: 'HEAD', redirect: 'follow' });
      if (res.ok) {
        console.log(`OK (${res.status}): ${url}`);
        ok++;
      } else {
        console.warn(`FAIL (${res.status}): ${url}`);
        failed++;
      }
    } catch (err) {
      console.warn(`ERR: ${url} -> ${err.message}`);
      failed++;
    }
  }
  console.log(`\nSummary: ${ok} verified, ${failed} failed.`);
  if (failed > 0) process.exitCode = 1;
}

main();
