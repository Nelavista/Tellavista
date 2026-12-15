/**
 * Client-side checks that mirror the web forms (apps/web/src/routes/Signup.tsx,
 * ResetPassword.tsx, Settings.tsx). The API is still the authority; these only
 * stop an obviously wrong request and say why in plain words.
 */
const USERNAME_RE = /^[A-Za-z0-9_.-]+$/;
export const MIN_PASSWORD = 10;

export function signupProblem(input: {
  email: string;
  username: string;
  password: string;
  accepted: boolean;
}): string | null {
  if (!input.email.includes('@')) return 'Enter a valid email address.';
  if (input.username.length < 3 || input.username.length > 40 || !USERNAME_RE.test(input.username)) {
    return 'Usernames are 3-40 characters: letters, numbers, dot, dash or underscore.';
  }
  if (input.password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters for your password.`;
  if (!input.accepted) return 'Please accept the terms to continue.';
  return null;
}

export function newPasswordProblem(password: string, confirm: string): string | null {
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters for your password.`;
  if (password !== confirm) return 'The two passwords do not match.';
  return null;
}

/** `YYYY-MM-DD`, a real calendar date, not in the future, after 1900. */
export function dateOfBirthProblem(value: string, today: Date = new Date()): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return 'Use the format YYYY-MM-DD, for example 2004-05-17.';
  const [y, m, d] = value.split('-').map(Number) as [number, number, number];
  const date = new Date(Date.UTC(y, m - 1, d));
  if (date.getUTCFullYear() !== y || date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) {
    return 'That date does not exist.';
  }
  if (y < 1900) return 'Check the year.';
  if (date.getTime() > today.getTime()) return 'A date of birth cannot be in the future.';
  return null;
}
