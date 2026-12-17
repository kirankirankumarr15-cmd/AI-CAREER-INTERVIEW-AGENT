export interface PracticeProblemItem {
  id: string;
  category: 'frontend';
  title: string;
  topic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  questionType: 'mcq' | 'output' | 'fix_bug' | 'concept' | 'coding';
  interviewFrequency: 'Common' | 'Occasional';
  languages: string[];
  prompt: string;
  options?: string[];
  starterCode?: string;
  modelAnswer: string;
  explanation: string;
  hints: string[];
  estimatedMinutes: number;
}

export interface PracticeResourceItem {
  id: string;
  topic: string;
  title: string;
  source: string;
  type: 'docs' | 'video' | 'article' | 'practice' | 'cheatsheet';
  url: string;
  estimatedMinutes: number;
  reason: string;
}

export const FRONTEND_RESOURCES: PracticeResourceItem[] = [
  { id: 'res-html-sem', topic: 'HTML Semantics', title: 'Semantics in HTML', source: 'MDN Web Docs', type: 'docs', url: 'https://developer.mozilla.org/en-US/docs/Glossary/Semantics', estimatedMinutes: 8, reason: 'Understand landmark tags and screen-reader structure.' },
  { id: 'res-css-flex', topic: 'CSS Layout', title: 'Basic Concepts of Flexbox', source: 'MDN Web Docs', type: 'docs', url: 'https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_flexible_box_layout/Basic_concepts_of_flexbox', estimatedMinutes: 12, reason: 'Master main/cross axis alignment and flex-grow/shrink.' },
  { id: 'res-css-grid', topic: 'CSS Layout', title: 'Basic Concepts of Grid Layout', source: 'MDN Web Docs', type: 'docs', url: 'https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_grid_layout/Basic_concepts_of_grid_layout', estimatedMinutes: 12, reason: 'Build responsive 2D layouts with grid-template-columns.' },
  { id: 'res-resp', topic: 'Responsive Design', title: 'Learn Responsive Design', source: 'web.dev', type: 'docs', url: 'https://web.dev/learn/design', estimatedMinutes: 15, reason: 'Media queries, fluid typography, and mobile-first breakpoints.' },
  { id: 'res-a11y', topic: 'Accessibility', title: 'Introduction to Web Accessibility', source: 'W3C WAI', type: 'docs', url: 'https://www.w3.org/WAI/fundamentals/accessibility-intro/', estimatedMinutes: 10, reason: 'Core WCAG principles, keyboard focus, and ARIA roles.' },
  { id: 'res-js-closure', topic: 'JavaScript Fundamentals', title: 'Variable Scope & Closure', source: 'javascript.info', type: 'article', url: 'https://javascript.info/closure', estimatedMinutes: 15, reason: 'Lexical environments and why closures retain outer variables.' },
  { id: 'res-js-async', topic: 'JavaScript Fundamentals', title: 'Async/await', source: 'javascript.info', type: 'article', url: 'https://javascript.info/async-await', estimatedMinutes: 12, reason: 'Clean error handling and microtask scheduling with promises.' },
  { id: 'res-dom', topic: 'DOM & Events', title: 'EventTarget.addEventListener()', source: 'MDN Web Docs', type: 'docs', url: 'https://developer.mozilla.org/en-US/docs/Web/API/EventTarget/addEventListener', estimatedMinutes: 10, reason: 'Event bubbling, capturing, and delegation patterns.' },
  { id: 'res-perf', topic: 'Browser Rendering', title: 'Critical Rendering Path', source: 'web.dev', type: 'article', url: 'https://web.dev/articles/critical-rendering-path', estimatedMinutes: 12, reason: 'How DOM, CSSOM, layout, and paint affect page speed.' },
  { id: 'res-react-render', topic: 'React', title: 'Render and Commit', source: 'react.dev', type: 'docs', url: 'https://react.dev/learn/render-and-commit', estimatedMinutes: 10, reason: 'Understand when React re-renders and commits DOM updates.' },
  { id: 'res-react-effect', topic: 'React', title: 'useEffect Reference', source: 'react.dev', type: 'docs', url: 'https://react.dev/reference/react/useEffect', estimatedMinutes: 15, reason: 'Avoid infinite loops, stale closures, and missing cleanups.' },
  { id: 'res-ts', topic: 'TypeScript Basics', title: 'Everyday Types', source: 'TypeScript Handbook', type: 'docs', url: 'https://www.typescriptlang.org/docs/handbook/2/basic-types.html', estimatedMinutes: 12, reason: 'Unions, interfaces, type narrowing, and strict typing.' },
  { id: 'res-forms', topic: 'Forms & Validation', title: 'Client-side Form Validation', source: 'MDN Web Docs', type: 'docs', url: 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Extensions/Forms/Form_validation', estimatedMinutes: 10, reason: 'Constraint validation API and accessible error messages.' },
  { id: 'res-fetch', topic: 'REST & Fetch', title: 'Using the Fetch API', source: 'MDN Web Docs', type: 'docs', url: 'https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API/Using_Fetch', estimatedMinutes: 10, reason: 'Handling HTTP status codes, AbortController, and JSON.' },
  { id: 'res-git', topic: 'Git Basics', title: 'git-rebase Documentation', source: 'Git Docs', type: 'docs', url: 'https://git-scm.com/docs/git-rebase', estimatedMinutes: 10, reason: 'Clean commit history vs merge commits.' },
];

function makeProblem(
  idx: number,
  topic: string,
  title: string,
  difficulty: 'Easy' | 'Medium' | 'Hard',
  questionType: PracticeProblemItem['questionType'],
  languages: string[],
  prompt: string,
  modelAnswer: string,
  explanation: string,
  hints: string[],
  interviewFrequency: 'Common' | 'Occasional' = 'Common'
): PracticeProblemItem {
  return {
    id: `fe-${String(idx).padStart(3, '0')}`,
    category: 'frontend',
    title,
    topic,
    difficulty,
    questionType,
    interviewFrequency,
    languages,
    prompt,
    modelAnswer,
    explanation,
    hints,
    estimatedMinutes: difficulty === 'Easy' ? 4 : difficulty === 'Medium' ? 7 : 10,
  };
}

export const FRONTEND_WEB_BANK: PracticeProblemItem[] = [
  makeProblem(1, 'HTML Semantics', 'Choosing Landmark Elements', 'Easy', 'mcq', ['HTML'], 'Which HTML5 element best wraps the primary navigation links of a site?', '<nav>', 'Use <nav> for major navigation blocks so screen readers can jump directly to them.', ['Think about landmark roles.']),
  makeProblem(2, 'HTML Semantics', 'Button vs Anchor Tag', 'Easy', 'concept', ['HTML'], 'When should you use <button> instead of <a href="#">?', 'Use <button> for in-page actions/submissions and <a> for navigation to a URL.', '<button> supports Space/Enter activation and proper ARIA button semantics.', ['Does it change the URL?']),
  makeProblem(3, 'HTML Semantics', 'Heading Hierarchy Order', 'Easy', 'fix_bug', ['HTML'], 'A page jumps from <h1> directly to <h4> for styling. Why is this a bug?', 'Skipped heading levels confuse screen-reader outline navigation; use CSS for size instead.', 'Maintain sequential h1 -> h2 -> h3 order.', ['Separate visual size from semantic level.']),
  makeProblem(4, 'CSS Layout', 'Centering with Flexbox', 'Easy', 'coding', ['CSS'], 'Write the two Flexbox properties on a container to center a child both horizontally and vertically.', 'justify-content: center; align-items: center;', 'justify-content aligns along the main axis; align-items aligns along the cross axis.', ['Main axis vs cross axis.']),
  makeProblem(5, 'CSS Layout', 'Flex Shrink Behavior', 'Medium', 'output', ['CSS'], 'A flex child with width: 300px shrinks inside a 200px container. Which property prevents shrinking?', 'flex-shrink: 0;', 'By default flex-shrink is 1, allowing items to shrink below their basis.', ['Check flex-shrink default value.']),
  makeProblem(6, 'CSS Layout', 'Responsive Auto-Fit Grid', 'Medium', 'coding', ['CSS'], 'Write a CSS Grid rule for equal columns at least 240px wide that wrap automatically.', 'grid-template-columns: repeat(auto-fit, minmax(240px, 1fr));', 'repeat(auto-fit, minmax(...)) creates fluid responsive cards without media queries.', ['Use repeat() with minmax().']),
  makeProblem(7, 'CSS Layout', 'Sticky vs Fixed Positioning', 'Easy', 'concept', ['CSS'], 'How does position: sticky differ from position: fixed?', 'sticky stays in normal flow until its scroll threshold is reached, bounded by its parent.', 'fixed is always relative to the viewport and removed from normal flow.', ['Check parent container boundaries.']),
  makeProblem(8, 'Responsive Design', 'Mobile-First Media Queries', 'Easy', 'concept', ['CSS'], 'Why do teams prefer min-width over max-width media queries?', 'Mobile-first starts with base mobile styles and progressively enhances larger screens.', 'Reduces CSS overrides and keeps mobile bundles lean.', ['Start from the smallest screen.']),
  makeProblem(9, 'Responsive Design', 'Fluid Typography with clamp()', 'Medium', 'coding', ['CSS'], 'Use CSS clamp() to scale font-size between 1rem and 2rem based on 2.5vw.', 'font-size: clamp(1rem, 2.5vw, 2rem);', 'clamp(min, preferred, max) prevents text from becoming too small or too large.', ['Order is min, preferred, max.']),
  makeProblem(10, 'Accessibility', 'Accessible Icon-Only Buttons', 'Easy', 'fix_bug', ['HTML', 'ARIA'], 'An icon-only close button <button><X /></button> has no text. How do you make it accessible?', 'Add aria-label="Close modal" (or visually hidden text).', 'Screen readers announce the accessible name; without it they only say "button".', ['Provide an accessible name.']),
  makeProblem(11, 'Accessibility', 'Focus-Visible Outlines', 'Easy', 'concept', ['CSS', 'ARIA'], 'Why should you avoid outline: none without a replacement?', 'Keyboard users lose track of which element has focus.', 'Use :focus-visible to show clear focus rings for keyboard navigation.', ['Think about Tab navigation.']),
  makeProblem(12, 'Accessibility', 'Modal Escape & Focus Trap', 'Medium', 'concept', ['JavaScript', 'ARIA'], 'What two keyboard behaviors must an accessible dialog modal support?', 'Closing on Escape and trapping Tab focus inside the modal.', 'Prevents keyboard users from tabbing behind the backdrop.', ['Test with Tab and Esc.']),
  makeProblem(13, 'JavaScript Fundamentals', 'Closure Counter Output', 'Easy', 'output', ['JavaScript'], 'What does a closure counter return on 3 calls if count starts at 0 and increments?', '1, 2, 3', 'The inner function retains a live reference to count in its lexical environment.', ['Lexical scope persists after outer function returns.']),
  makeProblem(14, 'JavaScript Fundamentals', 'var vs let in Loops', 'Medium', 'output', ['JavaScript'], 'for (var i = 0; i < 3; i++) setTimeout(() => console.log(i), 0); prints what?', '3, 3, 3', 'var is function-scoped so all callbacks share the same i; let creates a new binding per iteration.', ['var has function scope.']),
  makeProblem(15, 'JavaScript Fundamentals', 'Event Loop Microtask Order', 'Medium', 'output', ['JavaScript'], 'Order of logs: console.log(1); setTimeout(() => console.log(2), 0); Promise.resolve().then(() => console.log(3)); console.log(4);', '1, 4, 3, 2', 'Synchronous code runs first, then microtasks (Promises), then macrotasks (setTimeout).', ['Microtasks drain before macrotasks.']),
  makeProblem(16, 'JavaScript Fundamentals', 'this Binding in Arrow Functions', 'Medium', 'concept', ['JavaScript'], 'Why does an arrow function inside an object method not bind this to the object?', 'Arrow functions inherit this lexically from their enclosing scope.', 'Use a regular method shorthand when you need dynamic receiver this.', ['Lexical this vs dynamic this.']),
  makeProblem(17, 'JavaScript Fundamentals', 'Promise.all vs Promise.allSettled', 'Medium', 'concept', ['JavaScript'], 'When should you choose Promise.allSettled over Promise.all?', 'When you need all results even if some promises reject.', 'Promise.all rejects immediately on the first failure.', ['What happens on a single rejection?']),
  makeProblem(18, 'JavaScript Fundamentals', 'Array map vs filter vs reduce', 'Easy', 'coding', ['JavaScript'], 'Given users = [{name:"A", active:true}, {name:"B", active:false}], return active names.', 'users.filter(u => u.active).map(u => u.name)', 'filter selects matching items; map transforms each item.', ['Chain filter then map.']),
  makeProblem(19, 'JavaScript Fundamentals', 'Debounce Implementation', 'Hard', 'coding', ['JavaScript'], 'Write a debounce(fn, delay) function that delays invoking fn until delay ms after the last call.', 'function debounce(fn, delay){ let t; return (...a)=>{ clearTimeout(t); t=setTimeout(()=>fn(...a), delay); }; }', 'Clearing the previous timer ensures only the final burst triggers fn.', ['Store timer ID in a closure.']),
  makeProblem(20, 'JavaScript Fundamentals', 'Optional Chaining & Nullish Coalescing', 'Easy', 'output', ['JavaScript'], 'What is the value of (0 ?? 10) vs (0 || 10)?', '0 and 10', '?? only falls back on null or undefined, whereas || falls back on any falsy value.', ['0 is falsy, not nullish.']),
  makeProblem(21, 'DOM & Events', 'Event Delegation Pattern', 'Medium', 'concept', ['JavaScript'], 'How do you handle clicks on 500 list items efficiently?', 'Attach one click listener on the parent <ul> and check e.target.closest("li").', 'Event bubbling lets a single listener handle dynamically added children too.', ['Use bubbling + closest().']),
  makeProblem(22, 'DOM & Events', 'preventDefault vs stopPropagation', 'Easy', 'concept', ['JavaScript'], 'What is the difference between e.preventDefault() and e.stopPropagation()?', 'preventDefault stops browser default action (like form submit); stopPropagation stops bubbling up.', 'They control completely different mechanisms.', ['Default action vs event bubbling.']),
  makeProblem(23, 'Browser Rendering', 'Reflow vs Repaint', 'Medium', 'concept', ['CSS', 'JavaScript'], 'Why is animating transform: translateX() faster than animating left?', 'transform runs on the compositor without triggering layout/reflow.', 'Changing left forces layout recalculation on every frame.', ['Compositor-only properties.']),
  makeProblem(24, 'Browser Rendering', 'defer vs async on Script Tags', 'Medium', 'concept', ['HTML', 'JavaScript'], 'How does <script defer> differ from <script async>?', 'defer preserves script order and runs after HTML parsing; async runs immediately when downloaded.', 'Use defer for dependent app scripts.', ['Order guarantee vs immediate execution.']),
  makeProblem(25, 'React', 'Why Index Keys Cause Bugs', 'Easy', 'fix_bug', ['React', 'TypeScript'], 'Using array index as key in a sortable list breaks input state. Why?', 'Index keys tie component state to position rather than item identity.', 'Use a stable unique ID like item.id.', ['Key tracks identity across renders.']),
  makeProblem(26, 'React', 'Stale State in Multiple Updates', 'Medium', 'fix_bug', ['React', 'JavaScript'], 'Calling setCount(count + 1) twice in one handler only increments by 1. Fix it.', 'Use functional updater: setCount(c => c + 1).', 'Functional updates queue against the latest pending state.', ['Pass a callback to setCount.']),
  makeProblem(27, 'React', 'useEffect Cleanup for Fetch', 'Medium', 'coding', ['React', 'TypeScript'], 'How do you cancel an in-flight fetch inside useEffect when dependencies change?', 'Create an AbortController and return () => controller.abort() from useEffect.', 'Prevents race conditions and state updates from stale requests.', ['Use AbortController in cleanup.']),
  makeProblem(28, 'React', 'useMemo vs useCallback', 'Medium', 'concept', ['React', 'TypeScript'], 'What is the difference between useMemo and useCallback?', 'useMemo caches a computed value; useCallback caches a function reference.', 'Both prevent unnecessary work when paired with React.memo.', ['Value vs function reference.']),
  makeProblem(29, 'React', 'Avoiding Unnecessary Context Re-renders', 'Hard', 'concept', ['React', 'TypeScript'], 'All consumers re-render when a Context value object is recreated every render. How do you fix it?', 'Memoize the context value with useMemo or split state and dispatch contexts.', 'New object identity triggers all useContext subscribers.', ['Stabilize value reference.']),
  makeProblem(30, 'React', 'Derived State Anti-Pattern', 'Medium', 'fix_bug', ['React', 'TypeScript'], 'A component stores fullName in useState and syncs it via useEffect from firstName + lastName. Improve it.', 'Compute const fullName = `${firstName} ${lastName}` directly during render.', 'Avoids extra render pass and state synchronization bugs.', ['Compute derived values inline.']),
  makeProblem(31, 'TypeScript Basics', 'interface vs type Alias', 'Easy', 'concept', ['TypeScript'], 'When must you use type instead of interface in TypeScript?', 'For union types (e.g. "idle" | "loading"), tuples, and mapped types.', 'Interfaces support declaration merging; type aliases support unions.', ['Try writing a union with interface.']),
  makeProblem(32, 'TypeScript Basics', 'Narrowing Unknown Errors', 'Easy', 'coding', ['TypeScript'], 'Safely extract a message string from catch (err: unknown).', 'err instanceof Error ? err.message : "Unknown error"', 'Narrowing unknown with instanceof avoids unsafe any casts.', ['Use instanceof Error.']),
  makeProblem(33, 'TypeScript Basics', 'Generic Identity Function', 'Medium', 'coding', ['TypeScript'], 'Write a generic TypeScript function firstItem<T>(arr: T[]): T | undefined.', 'function firstItem<T>(arr: T[]): T | undefined { return arr[0]; }', 'Preserves the element type instead of returning any.', ['Add <T> type parameter.']),
  makeProblem(34, 'Forms & Validation', 'Controlled vs Uncontrolled Inputs', 'Easy', 'concept', ['React', 'HTML'], 'When is a controlled input preferred over an uncontrolled input?', 'When you need instant validation, formatting, or conditional disabling as the user types.', 'Controlled inputs bind value + onChange to React state.', ['Live validation needs React state.']),
  makeProblem(35, 'Forms & Validation', 'Accessible Form Error Association', 'Medium', 'fix_bug', ['HTML', 'ARIA'], 'How do you link an input to its error message for screen readers?', 'Set aria-invalid="true" and aria-describedby="email-error" pointing to the error element id.', 'Screen readers read the error immediately when the input is focused.', ['Use aria-describedby.']),
  makeProblem(36, 'REST & Fetch', 'Fetch Does Not Reject on 404/500', 'Easy', 'fix_bug', ['JavaScript'], 'Why does fetch("/api/data").catch(...) miss HTTP 404 or 500 responses?', 'fetch only rejects on network failure; you must check if (!res.ok) throw new Error(...).', 'Always check res.ok before calling res.json().', ['Check res.ok explicitly.']),
  makeProblem(37, 'REST & Fetch', 'Idempotent HTTP Methods', 'Medium', 'mcq', ['REST'], 'Which HTTP method is NOT idempotent by specification?', 'POST', 'GET, PUT, and DELETE are idempotent; repeated POSTs can create duplicate resources.', ['Think about creating a new record twice.']),
  makeProblem(38, 'REST & Fetch', 'Safe Credentials on Same-Origin Fetch', 'Easy', 'concept', ['JavaScript'], 'Which fetch option ensures session cookies are sent on same-origin API calls?', 'credentials: "same-origin"', 'Ensures auth cookies are included consistently across browsers.', ['Check the credentials option.']),
  makeProblem(39, 'Git Basics', 'git merge vs git rebase', 'Medium', 'concept', ['Git'], 'What is the main difference between git merge and git rebase?', 'merge creates a merge commit preserving history; rebase replays commits linearly onto another branch.', 'Never rebase shared public branches.', ['Linear history vs merge commit.']),
  makeProblem(40, 'Git Basics', 'Undoing a Committed Change Safely', 'Easy', 'concept', ['Git'], 'Which Git command safely undoes a pushed commit without rewriting shared history?', 'git revert <commit-hash>', 'revert creates a new inverse commit instead of rewriting history like reset --hard.', ['Create a new inverse commit.']),
];
