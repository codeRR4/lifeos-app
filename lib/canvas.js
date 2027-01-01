// Reads Canvas with the owner's access token. The token can do anything the owner can, so this file only ever sends GET.
import { fail } from './auth.js';

const KIND = { Page: 'pages', Assignment: 'assignments', Quiz: 'quizzes', Discussion: 'discussion_topics' };
const PATH = /courses\/[\d~]+\/(?:assignments|quizzes|discussion_topics|pages)\/(?:[\w~-]|%(?!2[ef])[\da-f]{2})+/i;
const ID = /^[\d~]+$/;

function site() {
  const { CANVAS_URL, CANVAS_TOKEN } = process.env;
  if (!CANVAS_URL || !CANVAS_TOKEN) throw fail(501, 'Canvas is not connected yet.');
  try { return `https://${new URL(CANVAS_URL.trim().replace(/^(https?:\/\/)?/i, 'https://')).host}`; } catch { throw fail(501, 'CANVAS_URL should look like https://canvas.yourschool.edu'); }
}
const web = (u, base) => { try { const x = new URL(u, base); return /^https?:$/.test(x.protocol) ? x.href : ''; } catch { return ''; } };
async function get(path) {
  const base = site(), out = [];
  // shortcut: stops after 10 pages of 100, raise if a course ever has more than 1,000 assignments
  for (let url = `${base}/api/v1/${path}`, n = 0; url && n < 10; n++) {
    const r = await fetch(url, { headers: { authorization: `Bearer ${process.env.CANVAS_TOKEN.trim()}`, accept: 'application/json+canvas-string-ids' }, signal: AbortSignal.timeout(20e3) }).catch(() => null);
    // Canvas also says 401 for "not allowed"; only a bad token comes with this header.
    if (r?.status === 401 && r.headers.has('www-authenticate')) throw fail(502, 'Canvas did not accept your access token. It may have expired. Make a new one and update CANVAS_TOKEN.');
    const body = r?.ok ? await r.json().catch(() => null) : null;
    if (!body) throw fail(502, 'Canvas did not answer. Check CANVAS_URL, or try again soon.');
    if (!Array.isArray(body)) return body;
    out.push(...body);
    const next = r.headers.get('link')?.match(/<([^>]+)>;\s*rel="next"/)?.[1];
    url = next && new URL(next).origin === base ? next : '';   // the token goes to the school's own address only
  }
  return out;
}

export async function overview(now = Date.now()) {
  const base = site(), day = n => new Date(now + n * 864e5).toISOString();
  const [planner, all, cards] = await Promise.all([get(`planner/items?per_page=100&start_date=${day(-14)}&end_date=${day(120)}`), get('courses?enrollment_state=active&include[]=total_scores&per_page=100'), get('dashboard/dashboard_cards').catch(() => null)]);
  // The courses on the Canvas dashboard, in its order. Without that list, every active course is better than none.
  const shown = cards ? cards.flatMap(d => all.find(c => String(c.id) === String(d.id)) || []) : all;
  // Personal and group to-dos carry no course, so they stay.
  const onDashboard = x => !cards || !x.course_id || cards.some(d => String(d.id) === String(x.course_id));
  const courses = shown.filter(c => c.name).map(c => { const e = c.enrollments?.find(e => e.computed_current_score != null || e.computed_current_grade); return { id: c.id, name: c.name, code: c.course_code || '', score: e?.computed_current_score ?? null, grade: e?.computed_current_grade || '' }; });
  const news = courses.length ? await get(`announcements?per_page=100&active_only=true&${courses.map(c => `context_codes[]=course_${c.id}`).join('&')}`).catch(() => null) : [];
  return {
    courses,
    items: planner.filter(x => x.plannable_date && onDashboard(x) && !x.planner_override?.dismissed && !['announcement', 'calendar_event'].includes(x.plannable_type)).map(x => {
      const url = x.html_url ? web(x.html_url, base) : '', s = x.submissions || {};
      return { id: `${x.plannable_type}-${x.plannable_id}`, title: x.plannable?.title || 'Untitled', course: x.context_name || '', courseId: String(x.course_id || ''), due: x.plannable_date, url, read: url.match(PATH)?.[0] || '', done: !!(s.submitted || s.graded || s.excused || x.planner_override?.marked_complete) };
    }),
    announcements: news && news.map(a => { const id = a.context_code?.slice(7); return { title: a.title || 'Untitled', course: courses.find(c => c.id === id)?.name || '', posted: a.posted_at, read: `courses/${id}/discussion_topics/${a.id}`, url: web(a.html_url, base) }; }),
  };
}

// Teachers can switch parts of a course off, so each part may be null on its own.
export async function course(id) {
  if (!ID.test(id)) throw fail(400, 'Unknown course.');
  const base = site(), at = `courses/${id}`, orNull = e => { if (/token/.test(e.message)) throw e; return null; };
  const [assignments, modules] = await Promise.all([get(`${at}/assignments?per_page=100&order_by=due_at&include[]=submission`).catch(orNull), get(`${at}/modules?per_page=100&include[]=items`).catch(orNull)]);
  // Canvas leaves the items out of long modules; ask for those separately.
  if (modules) await Promise.all(modules.filter(m => !m.items && m.items_count).map(async m => { m.items = await get(`${at}/modules/${m.id}/items?per_page=100`).catch(orNull); }));
  return {   // id: as the planner names it, so the same work is one item in both lists
    assignments: assignments && assignments.map(a => { const s = a.submission || {}; return { id: a.quiz_id ? `quiz-${a.quiz_id}` : a.discussion_topic?.id ? `discussion_topic-${a.discussion_topic.id}` : `assignment-${a.id}`, title: a.name || 'Untitled', due: a.due_at, points: a.points_possible, score: s.score ?? null, grade: s.grade || '', state: s.excused ? 'Excused' : s.grade ? '' : s.submitted_at ? 'Submitted' : s.missing ? 'Missing' : '', read: `${at}/assignments/${a.id}`, url: web(a.html_url, base) }; }),
    modules: modules && modules.map(m => ({ name: m.name, items: m.items && m.items.map(i => ({ title: i.title, heading: i.type === 'SubHeader', read: KIND[i.type] ? `${at}/${KIND[i.type]}/${i.type === 'Page' ? encodeURIComponent(i.page_url) : i.content_id}` : '', url: i.external_url || i.html_url ? web(i.external_url || i.html_url, base) : '' })) })),
  };
}

export async function read(path) {
  if (path.match(PATH)?.[0] !== path) throw fail(400, 'Unknown Canvas item.');
  const x = await get(path);
  return { base: site(), html: x.description || x.message || x.body || '', due: x.due_at || null, points: x.points_possible ?? null, locked: x.lock_explanation ? 'This is locked in Canvas right now.' : '' };
}
