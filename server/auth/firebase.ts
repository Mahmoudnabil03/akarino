import "server-only";
import { decodeProtectedHeader, importX509, jwtVerify } from "jose";
import { env } from "@/lib/env";

const CERTS_URL = "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";
const CACHE_TTL_MS = 60 * 60 * 1000;

export type FirebaseSession = { uid: string; email: string; emailVerified: boolean; name?: string };
export type VerifyFirebaseOptions = { projectId?: string; fetchCerts?: () => Promise<Record<string, string>> };

type CertKeyCache = { map: Record<string, CryptoKey>; expiry: number };
let certKeyCache: CertKeyCache | null = null;

async function fetchGoogleCerts(): Promise<Record<string, string>> {
  const response = await fetch(CERTS_URL, { signal: AbortSignal.timeout(10_000) });
  if (!response.ok) throw new Error(`Firebase certificate fetch failed (${response.status})`);
  return response.json() as Promise<Record<string, string>>;
}

// Parses Firebase's rotating X.509 signing certificates into CryptoKeys and caches them.
async function getKeyForKid(kid: string, fetchCerts: () => Promise<Record<string, string>>): Promise<CryptoKey | null> {
  if (certKeyCache && certKeyCache.expiry > Date.now() && certKeyCache.map[kid]) return certKeyCache.map[kid];
  const certs = await fetchCerts();
  const map: Record<string, CryptoKey> = {};
  for (const [keyId, pem] of Object.entries(certs)) {
    try {
      map[keyId] = await importX509(pem, "RS256");
    } catch {
      // Ignore malformed or unsupported certificates; Firebase rotates these regularly.
    }
  }
  certKeyCache = { map, expiry: Date.now() + CACHE_TTL_MS };
  return map[kid] ?? null;
}

// Verifies a Firebase ID token (RS256 JWT) against Google's public signing certificates.
// Stateless: no service-account secret is required. Returns null for any invalid token.
export async function verifyFirebaseIdToken(token: string, options: VerifyFirebaseOptions = {}): Promise<FirebaseSession | null> {
  const projectId = options.projectId ?? env.firebaseProjectId;
  if (!projectId || !token) return null;
  try {
    const header = await decodeProtectedHeader(token);
    if (!header.kid || header.alg !== "RS256") return null;
    const key = await getKeyForKid(header.kid, options.fetchCerts ?? fetchGoogleCerts);
    if (!key) return null;
    const { payload } = await jwtVerify(token, key, {
      issuer: `https://securetoken.google.com/${projectId}`,
      audience: projectId,
      algorithms: ["RS256"],
    });
    const claims = payload as Record<string, unknown>;
    const email = typeof claims.email === "string" ? claims.email : "";
    const uid = typeof claims.user_id === "string" ? claims.user_id : typeof claims.sub === "string" ? claims.sub : "";
    const emailVerified = claims.email_verified === true;
    const name = typeof claims.name === "string" ? claims.name : undefined;
    if (!email || !uid) return null;
    return { uid, email, emailVerified, name };
  } catch {
    return null;
  }
}
