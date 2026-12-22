import forge from "node-forge";
import { SignJWT, importPKCS8 } from "jose";
import { beforeAll, describe, expect, it } from "vitest";
import { verifyFirebaseIdToken } from "@/server/auth/firebase";

const PROJECT_ID = "test-project";
const KID = "test-kid";
let certPem: string;
let privateKey: Awaited<ReturnType<typeof importPKCS8>>;

beforeAll(async () => {
  const keys = forge.pki.rsa.generateKeyPair({ bits: 2048, e: 0x10001 });
  const cert = forge.pki.createCertificate();
  cert.publicKey = keys.publicKey;
  cert.serialNumber = "01";
  cert.validity.notBefore = new Date();
  cert.validity.notAfter = new Date(Date.now() + 86_400_000);
  const attrs = [{ name: "commonName", value: "akarino-test" }];
  cert.setSubject(attrs);
  cert.setIssuer(attrs);
  cert.sign(keys.privateKey, forge.md.sha256.create());
  certPem = forge.pki.certificateToPem(cert);
  // node-forge's privateKeyToPem emits PKCS#1; jose's importPKCS8 requires PKCS#8.
  const privateKeyInfo = forge.pki.wrapRsaPrivateKey(forge.pki.privateKeyToAsn1(keys.privateKey));
  privateKey = await importPKCS8(forge.pki.privateKeyInfoToPem(privateKeyInfo), "RS256");
});

async function signToken(options: { audience?: string; expiresIn?: string; kid?: string; emailVerified?: boolean } = {}): Promise<string> {
  return new SignJWT({ email: "admin@example.com", user_id: "uid-123", email_verified: options.emailVerified ?? true })
    .setProtectedHeader({ alg: "RS256", kid: options.kid ?? KID })
    .setIssuer(`https://securetoken.google.com/${PROJECT_ID}`)
    .setAudience(options.audience ?? PROJECT_ID)
    .setIssuedAt()
    .setExpirationTime(options.expiresIn ?? "1h")
    .sign(privateKey);
}

const fetchKnownCerts = async () => ({ [KID]: certPem });

describe("firebase id token verification", () => {
  it("accepts a valid token and returns the email and uid", async () => {
    const token = await signToken();
    const session = await verifyFirebaseIdToken(token, { projectId: PROJECT_ID, fetchCerts: fetchKnownCerts });
    expect(session).toEqual({ uid: "uid-123", email: "admin@example.com", emailVerified: true });
  });

  it("returns emailVerified false for an unverified email claim", async () => {
    const token = await signToken({ emailVerified: false });
    const session = await verifyFirebaseIdToken(token, { projectId: PROJECT_ID, fetchCerts: fetchKnownCerts });
    expect(session?.emailVerified).toBe(false);
  });

  it("rejects an expired token", async () => {
    const token = await signToken({ expiresIn: "-1h" });
    const session = await verifyFirebaseIdToken(token, { projectId: PROJECT_ID, fetchCerts: fetchKnownCerts });
    expect(session).toBeNull();
  });

  it("rejects a token issued for another audience", async () => {
    const token = await signToken({ audience: "other-project" });
    const session = await verifyFirebaseIdToken(token, { projectId: PROJECT_ID, fetchCerts: fetchKnownCerts });
    expect(session).toBeNull();
  });

  it("rejects a token signed by an unknown key", async () => {
    const token = await signToken({ kid: "unknown-kid" });
    const session = await verifyFirebaseIdToken(token, { projectId: PROJECT_ID, fetchCerts: async () => ({}) });
    expect(session).toBeNull();
  });
});
