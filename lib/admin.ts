// Device-only child lock. Supabase authentication and family policies still apply.
export const ADMIN_COOKIE = "taym_admin";

export async function pinVerifier(
  pin: string,
  salt: string = crypto.randomUUID(),
) {
  if (!/^\d{4}$/.test(pin)) throw new Error("Expected four digits");
  const bytes = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    bytes.encode(pin),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      hash: "SHA-256",
      iterations: 120000,
      salt: bytes.encode(salt),
    },
    key,
    256,
  );
  return salt + "." + btoa(String.fromCharCode(...new Uint8Array(bits)));
}
export const UNLOCK_COOKIE = "taym_unlock_epoch";
