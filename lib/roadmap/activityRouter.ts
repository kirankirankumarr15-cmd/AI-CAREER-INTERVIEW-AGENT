import type { RoadmapTaskItem } from '@/types';

export interface ActivityResolution {
  basePath: string;
  fullUrl: string;
  topic: string;
  subtopic: string;
  difficulty: 'Easy' | 'Medium' | 'Hard';
  label: string;
}

export function resolveRoadmapActivity(
  task: Pick<
    RoadmapTaskItem,
    'id' | 'title' | 'description' | 'category' | 'taskType' | 'estimatedMinutes' | 'priority' | 'resources' | 'topic' | 'subtopic' | 'difficulty'
  >,
  weekNumber: number,
  targetRole?: string
): ActivityResolution {
  const haystack = `${task.title} ${task.description} ${task.topic || ''} ${task.subtopic || ''} ${task.category}`.toLowerCase();

  let basePath = '/practice/dsa';
  let topic = task.topic || 'General';
  let subtopic = task.subtopic || '';
  let label = 'Practice Arena';

  if (haystack.includes('group discussion') || haystack.includes('gd ') || task.category === 'gd') {
    basePath = '/interview/gd';
    topic = 'Group Discussion';
    subtopic = subtopic || 'Multi-Bot Simulation';
    label = 'AI Multi-Bot Group Discussion';
  } else if (haystack.includes('mock interview') || haystack.includes('hr') || task.category === 'interview') {
    basePath = '/interview/room';
    topic = 'Mock Interview';
    subtopic = subtopic || (haystack.includes('hr') ? 'HR & Behavioral' : 'Technical & Behavioral');
    label = 'AI Interview Agent';
  } else if (haystack.includes('ats')) {
    basePath = '/resume/ats';
    topic = 'ATS Optimization';
    subtopic = subtopic || 'Keyword & Layout Audit';
    label = 'ATS Analyzer';
  } else if (haystack.includes('resume') || task.category === 'resume') {
    basePath = '/resume';
    topic = 'Resume Preparation';
    subtopic = subtopic || 'Impact Bullets & Formatting';
    label = 'AI Resume Studio';
  } else if (haystack.includes('tcs') || haystack.includes('nqt') || haystack.includes('full length placement mock') || task.taskType === 'assessment') {
    basePath = '/practice/packs/tcs-nqt';
    topic = 'TCS NQT & Placement Mock';
    subtopic = subtopic || 'Timed Mock Assessment';
    label = 'TCS Mock Test';
  } else if (haystack.includes('aptitude') || haystack.includes('quantitative') || haystack.includes('logical') || task.category === 'aptitude') {
    basePath = '/practice/aptitude';
    topic = 'Aptitude & Reasoning';
    subtopic = subtopic || 'Quantitative & Logical';
    label = 'Aptitude Practice';
  } else if (haystack.includes('operating system') || haystack.includes('concurrency') || haystack.includes('deadlock') || haystack.includes('memory management') || /\bos\b/.test(haystack)) {
    basePath = '/practice/os';
    topic = 'Operating Systems';
    subtopic = subtopic || 'Scheduling, Deadlocks & Memory';
    label = 'OS Fundamentals';
  } else if (haystack.includes('computer network') || haystack.includes('tcp/ip') || haystack.includes('networking') || /\bcn\b/.test(haystack)) {
    basePath = '/practice/cn';
    topic = 'Computer Networks';
    subtopic = subtopic || 'TCP/IP, HTTP & Routing';
    label = 'Networking Practice';
  } else if (haystack.includes('dbms') || haystack.includes('sql') || haystack.includes('indexing') || haystack.includes('normalization')) {
    basePath = '/practice/dbms';
    topic = 'DBMS & SQL';
    subtopic = subtopic || 'Indexing, Normalization & SQL';
    label = 'DBMS Fundamentals';
  } else if (haystack.includes('system design') || haystack.includes('architecture') || haystack.includes('scalability') || haystack.includes('caching') || haystack.includes('oop')) {
    basePath = '/practice/oop';
    topic = 'OOP & System Design';
    subtopic = subtopic || 'REST, Caching & Scalability';
    label = 'System Design Practice';
  } else if (haystack.includes('communication') || task.category === 'communication') {
    basePath = '/practice/communication';
    topic = 'Communication';
    subtopic = subtopic || '60-Second Speaking Drill';
    label = 'Communication Practice';
  } else if (haystack.includes('profile') || task.category === 'profile') {
    basePath = '/profile';
    topic = 'Student Profile';
    subtopic = subtopic || 'Career Verification';
    label = 'Student Profile';
  } else if (haystack.includes('project') || haystack.includes('reading')) {
    basePath = '/learn';
    topic = task.topic || 'Guided Learning';
    subtopic = subtopic || 'Resource & Checklist';
    label = 'Learning Resources';
  } else if (haystack.includes('programming') || haystack.includes('java') || haystack.includes('coding')) {
    basePath = '/practice/java';
    topic = 'Programming & Coding';
    subtopic = subtopic || 'Core Language Drills';
    label = 'Coding Practice';
  } else {
    // DSA or Daily Practice Drill
    basePath = '/practice/dsa';
    label = task.taskType === 'daily' ? 'Timed DSA Practice' : 'DSA Practice Arena';
    if (haystack.includes('graph') || haystack.includes('bfs') || haystack.includes('dfs') || haystack.includes('shortest path')) {
      topic = 'Graphs';
      subtopic = 'BFS, DFS & Shortest Path';
    } else if (haystack.includes('tree') || haystack.includes('bst')) {
      topic = 'Trees';
      subtopic = 'Trees & BST Traversals';
    } else if (haystack.includes('dynamic programming') || haystack.includes('memoization') || haystack.includes('tabulation')) {
      topic = 'Dynamic Programming';
      subtopic = 'Memoization & Tabulation';
    } else if (haystack.includes('linked list') || haystack.includes('stack') || haystack.includes('queue')) {
      topic = 'Stacks & Queues';
      subtopic = 'Linear Data Structures';
    } else {
      topic = 'Arrays';
      subtopic = subtopic || 'Arrays, Strings & Hashing';
    }
  }

  const difficulty: 'Easy' | 'Medium' | 'Hard' =
    task.difficulty || (task.priority === 'high' ? 'Medium' : 'Easy');

  const params = new URLSearchParams();
  params.set('roadmapTaskId', task.id);
  params.set('week', String(weekNumber));
  params.set('taskTitle', task.title);
  params.set('topic', topic);
  if (subtopic) params.set('subtopic', subtopic);
  params.set('difficulty', difficulty);
  if (targetRole) params.set('role', targetRole);
  params.set('duration', String(task.estimatedMinutes || 30));
  params.set('returnTo', '/roadmap');

  // If the stored resource URL already points to a valid non-generic internal module, prefer its path
  const rawUrl = task.resources?.[0]?.url || '';
  if (
    rawUrl.startsWith('/') &&
    rawUrl !== '/practice' &&
    rawUrl !== '/practice/technical' &&
    !rawUrl.includes('?')
  ) {
    basePath = rawUrl;
  }

  return {
    basePath,
    fullUrl: `${basePath}?${params.toString()}`,
    topic,
    subtopic,
    difficulty,
    label,
  };
}
