// A UI preference only. Requests still require a verified Supabase family user.
export const ADMIN_COOKIE = "taym_admin";
export function challenge() {
  const number = () => Math.floor(Math.random() * 7) + 12;
  const a = number(),
    b = Math.floor(Math.random() * 5) + 5;
  return { question: a + " × " + b, answer: String(a * b) };
}
