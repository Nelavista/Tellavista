/**
 * Deep links and universal links (D1).
 *
 * Two shapes reach the app: `nelavista://skills/…` and
 * `https://nelavista.com/skills/…`. Both resolve to the same typed route, and the
 * paths are the web's own (apps/web/src/App.tsx), so a link copied from the web
 * or an email opens the same screen in the app. Unknown paths return null rather
 * than a crash or a silent home redirect.
 *
 * Email links that carry a single-use token (verify email, reset password) are
 * parsed separately by `parseAuthLink`, because they must work signed out.
 */

export type Route =
  // Home tab
  | { name: 'home' }
  | { name: 'notifications' }
  // Academia tab
  | { name: 'academia' }
  | { name: 'materials' }
  | { name: 'material'; id: number }
  | { name: 'ask' }
  | { name: 'cbt' }
  | { name: 'cbt-history' }
  | { name: 'cbt-adaptive'; courseId?: number }
  | { name: 'course'; code: string }
  | { name: 'topic'; id: number }
  | { name: 'campus' }
  | { name: 'campus-map'; universityId?: number }
  // Skills tab
  | { name: 'skills' }
  | { name: 'my-learning' }
  | { name: 'lab' }
  | { name: 'languages' }
  | { name: 'skill'; slug: string }
  | { name: 'path'; slug: string }
  | { name: 'lesson'; slug: string }
  | { name: 'practice'; id: number }
  | { name: 'verification' }
  | { name: 'assessment'; slug: string }
  | { name: 'attempt-review'; id: number }
  | { name: 'practical' }
  | { name: 'practical-task'; slug: string }
  | { name: 'transcript' }
  // Work tab
  | { name: 'opportunities' }
  | { name: 'opportunity'; slug: string }
  | { name: 'matches' }
  | { name: 'eligibility' }
  | { name: 'applications' }
  | { name: 'discover'; category?: string }
  | { name: 'discover-detail'; slug: string }
  | { name: 'discover-mine'; tab?: 'archive' }
  | { name: 'gigs' }
  | { name: 'gig'; slug: string }
  | { name: 'gigs-mine' }
  | { name: 'work' }
  | { name: 'assignment'; id: number }
  | { name: 'messages'; assignmentId: number }
  | { name: 'submissions' }
  | { name: 'quality' }
  | { name: 'earnings' }
  // Me tab
  | { name: 'me' }
  | { name: 'settings' }
  | { name: 'profile' }
  | { name: 'change-password' }
  | { name: 'consents' }
  | { name: 'push-devices' }
  | { name: 'talent' }
  | { name: 'onboarding' };

export type AuthLink = { kind: 'verify-email'; token: string } | { kind: 'reset-password'; token: string };

const HOSTS = new Set([
  'nelavista.com',
  'www.nelavista.com',
  'dev.nelavista.com',
  'api-dev.nelavista.com',
]);

function parse(url: string): { parts: string[]; query: URLSearchParams } | null {
  let pathname: string;
  let search: string;
  try {
    const parsed = new URL(url);
    search = parsed.search;
    if (parsed.protocol === 'nelavista:') {
      // `nelavista://skills/lesson` puts "skills" in the host position.
      pathname = `${parsed.host}${parsed.pathname}`;
    } else if (HOSTS.has(parsed.host) && parsed.protocol === 'https:') {
      pathname = parsed.pathname;
    } else {
      return null;
    }
  } catch {
    return null;
  }
  return {
    parts: pathname.split('/').filter((part) => part.length > 0).map(decodeURIComponent),
    query: new URLSearchParams(search),
  };
}

function int(value: string | undefined): number | null {
  if (value === undefined || !/^\d+$/.test(value)) return null;
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? n : null;
}

export function parseAuthLink(url: string): AuthLink | null {
  const parsed = parse(url);
  if (!parsed) return null;
  const [head, second] = parsed.parts;
  const token = parsed.query.get('token');
  if (head !== 'auth' || !token) return null;
  if (second === 'verify') return { kind: 'verify-email', token };
  if (second === 'reset') return { kind: 'reset-password', token };
  return null;
}

export function parseDeepLink(url: string): Route | null {
  const parsed = parse(url);
  if (parsed === null) return null;
  const { parts, query } = parsed;
  const [head, second, third] = parts;

  if (!head || head === 'home') return { name: 'home' };
  if (head === 'notifications') return { name: 'notifications' };

  if (head === 'academia') {
    if (second === 'materials') {
      const id = int(third);
      if (third !== undefined) return id ? { name: 'material', id } : null;
      return { name: 'materials' };
    }
    if (second === 'ask') return { name: 'ask' };
    if (second === 'cbt') {
      if (third === 'history') return { name: 'cbt-history' };
      if (third === 'practice') {
        const courseId = int(query.get('course_id') ?? undefined);
        return courseId ? { name: 'cbt-adaptive', courseId } : { name: 'cbt-adaptive' };
      }
      return { name: 'cbt' };
    }
    if (second === 'courses' && third) return { name: 'course', code: third };
    if (second === 'topics') {
      const id = int(third);
      return id ? { name: 'topic', id } : null;
    }
    if (second === undefined) return { name: 'academia' };
    return null;
  }
  if (head === 'campus') {
    if (second === 'map') {
      const universityId = int(third);
      return universityId ? { name: 'campus-map', universityId } : { name: 'campus-map' };
    }
    return { name: 'campus' };
  }

  if (head === 'practice') {
    const id = int(second);
    return id ? { name: 'practice', id } : null;
  }
  if (head === 'skills') {
    // Literal routes must come before the skill-slug fallback, or `languages`
    // would open as a skill called "languages".
    if (second === 'languages') return { name: 'languages' };
    if (second === 'african-languages') return { name: 'lab' };
    if (second === 'my-learning') return { name: 'my-learning' };
    if (second === 'paths' && third) return { name: 'path', slug: third };
    if (second === 'lessons' && third) return { name: 'lesson', slug: third };
    if (second === 'practice' || second === 'tasks') {
      const id = int(third);
      return id ? { name: 'practice', id } : null;
    }
    if (second) return { name: 'skill', slug: second };
    return { name: 'skills' };
  }
  if (head === 'verification') {
    if (second === 'assessments' && third) return { name: 'assessment', slug: third };
    if (second === 'attempts') {
      const id = int(third);
      return id ? { name: 'attempt-review', id } : null;
    }
    if (second === 'practical') return third ? { name: 'practical-task', slug: third } : { name: 'practical' };
    return { name: 'verification' };
  }
  if (head === 'transcript') return { name: 'transcript' };

  if (head === 'opportunities') {
    if (second === 'matches') return { name: 'matches' };
    if (second === 'applications') return { name: 'applications' };
    if (second === 'discover') {
      if (third === 'mine') return { name: 'discover-mine' };
      // The web's own page for closed programmes; it is a tab of Mine in the app.
      // Match it before treating the segment as an opportunity slug.
      if (third === 'archive') return { name: 'discover-mine', tab: 'archive' };
      if (third) return { name: 'discover-detail', slug: third };
      const category = query.get('category');
      return category ? { name: 'discover', category } : { name: 'discover' };
    }
    if (second === 'gigs') {
      if (third === 'mine') return { name: 'gigs-mine' };
      return third ? { name: 'gig', slug: third } : { name: 'gigs' };
    }
    return second ? { name: 'opportunity', slug: second } : { name: 'opportunities' };
  }
  if (head === 'eligibility') return { name: 'eligibility' };
  if (head === 'work') {
    if (second === 'assignments') {
      const id = int(third);
      if (!id) return null;
      return parts[3] === 'messages' ? { name: 'messages', assignmentId: id } : { name: 'assignment', id };
    }
    if (second === 'submissions') return { name: 'submissions' };
    if (second === 'quality') return { name: 'quality' };
    return { name: 'work' };
  }
  if (head === 'earnings') return { name: 'earnings' };

  if (head === 'talent') return { name: 'talent' };
  if (head === 'onboarding') return { name: 'onboarding' };
  if (head === 'me') return { name: 'me' };
  if (head === 'settings') {
    if (second === 'security') return { name: 'change-password' };
    if (second === 'data') return { name: 'consents' };
    if (second === 'profile') return { name: 'profile' };
    return { name: 'settings' };
  }
  return null;
}

/** A push notification may carry `url` (absolute or a path) or `path`. */
export function routeFromNotification(data: Record<string, unknown>): Route | null {
  const raw = typeof data.url === 'string' ? data.url : typeof data.path === 'string' ? data.path : null;
  if (!raw) return null;
  if (raw.startsWith('/')) return parseDeepLink(`nelavista:/${raw}`);
  return parseDeepLink(raw);
}
