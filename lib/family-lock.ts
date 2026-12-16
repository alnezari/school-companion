"use client";

// This is a convenience gate for an already signed-in family, not an authentication
// token. Server-side authorization must never rely on this device-local verifier.
const STORAGE_KEY = "taym.family-lock.v1";
const ITERATIONS = 600_000;
type Verifier = { userId: string; salt: string; hash: string };
type OnlineVerifier = (password: string) => Promise<string>;
let activeUserId: string | null = null;
let cacheRevision = 0;

function read(): Verifier | null {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "null");
    return value && typeof value.userId === "string" &&
      /^[0-9a-f]{32}$/.test(value.salt) && /^[0-9a-f]{64}$/.test(value.hash) ? value : null;
  } catch { return null; }
}
export function clearFamilyLock() {
  cacheRevision++;
  try { localStorage.removeItem(STORAGE_KEY); } catch {}
  try { sessionStorage.removeItem("taym.school-v2.parent"); } catch {}
}
export function syncFamilyLockUser(userId: string | null) {
  activeUserId = userId;
  const saved = read();
  if (saved && userId && saved.userId !== userId) clearFamilyLock();
}
const hex = (bytes: Uint8Array) => Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join("");
async function derive(password: string, saltHex: string) {
  const salt = Uint8Array.from(saltHex.match(/../g)!, byte => parseInt(byte, 16));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  return hex(new Uint8Array(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt,iterations:ITERATIONS}, key, 256)));
}
async function remember(password: string, userId: string, revision: number) {
  try {
    const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
    const hash = await derive(password, salt);
    if (activeUserId === userId && revision === cacheRevision) localStorage.setItem(STORAGE_KEY, JSON.stringify({userId,salt,hash}));
  } catch { /* Private browsing/unsupported storage: online verification still works. */ }
}
// Seed the device at successful email/password sign-in so the first parent
// unlock need not contact the server. PIN sign-in cannot know this password.
export async function enrollFamilyLock(password:string,userId:string) {
  syncFamilyLockUser(userId);
  await remember(password,userId,cacheRevision);
}
export const familyLockUser=()=>activeUserId;
export async function verifyFamilyLockOnline(password: string) {
  const response = await fetch("/api/school-v2/parent", {method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({password}),signal:AbortSignal.timeout(10000)});
  const result = await response.json();
  if (!response.ok || !result.ok || typeof result.userId !== "string") throw Error(result.error || "Unable to unlock.");
  return result.userId as string;
}
export async function verifyFamilyLock(password: string, online: OnlineVerifier = verifyFamilyLockOnline, forceOnline = false): Promise<"local" | "online"> {
  if (!password || password.length > 1024) throw Error("Enter the family account password.");
  const saved = read();
  const revision = cacheRevision, startingUser = activeUserId;
  if (!forceOnline && saved && (!activeUserId || saved.userId === activeUserId)) {
    try {
      const hash = await derive(password, saved.salt);
      if (hash === saved.hash && (!activeUserId || activeUserId === saved.userId) && cacheRevision === revision) { activeUserId=saved.userId;return "local"; }
      // An enrolled device always checks locally, including wrong entries.
      throw Error("Incorrect password. If you changed your account password, sign in again.");
    } catch(e) {
      if(e instanceof Error && e.message.startsWith("Incorrect password")) throw e;
      throw Error("Local lock verification unavailable. Sign in again to set up this device.");
    }
  }
  if (navigator.onLine === false) throw Error(saved && activeUserId === saved.userId && !forceOnline
    ? "Incorrect password."
    : "Connect to the internet once to verify the family password on this device.");
  const userId = await online(password);
  if ((startingUser && startingUser !== activeUserId) || (activeUserId && activeUserId !== userId) || cacheRevision !== revision) throw Error("The family account has changed. Sign in again.");
  activeUserId = userId;
  await remember(password, userId, revision);
  if (activeUserId !== userId || cacheRevision !== revision) throw Error("The family account has changed. Sign in again.");
  return "online";
}

