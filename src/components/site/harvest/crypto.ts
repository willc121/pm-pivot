// The real thing, in plain JavaScript, so the same code runs in the browser and in the build.
import { gcm } from "@noble/ciphers/aes.js";
import { x25519 } from "@noble/curves/ed25519.js";
import { hkdf } from "@noble/hashes/hkdf.js";
import { sha384 } from "@noble/hashes/sha2.js";
import { concatBytes, randomBytes } from "@noble/hashes/utils.js";
import { ml_kem768 } from "@noble/post-quantum/ml-kem.js";

type Bytes = Uint8Array;
type PublicKeys = { x25519: Bytes; mlkem: Bytes };
export type Receiver = { x25519: Bytes; mlkem: Bytes; public: PublicKeys };
/** Everything someone watching could save. None of it is secret. */
export type Saved = {
  to: { x25519: Bytes; mlkem?: Bytes };
  from: Bytes;
  /** The ML-KEM part. Only the quantum-safe copy has one. */
  capsule?: Bytes;
  nonce: Bytes;
  sealed: Bytes;
};

/** The person a message is for. The X25519 key is what a quantum computer would have to work out. */
export function createReceiver(): Receiver {
  const curve = x25519.keygen();
  const lattice = ml_kem768.keygen();
  return {
    x25519: curve.secretKey,
    mlkem: lattice.secretKey,
    public: { x25519: curve.publicKey, mlkem: lattice.publicKey },
  };
}

/** Turns the shared secrets into an AES-256 key. Everything mixed in here besides them is public. */
function aesKey(secrets: Bytes[], { to, from, capsule }: Pick<Saved, "to" | "from" | "capsule">) {
  const seen = sha384(concatBytes(to.x25519, from, ...(to.mlkem && capsule ? [to.mlkem, capsule] : [])));
  return hkdf(sha384, concatBytes(...secrets), seen, new TextEncoder().encode("harvest now, decrypt later"), 32);
}

function seal(bytes: Bytes, secrets: Bytes[], route: Pick<Saved, "to" | "from" | "capsule">): Saved {
  const nonce = randomBytes(12);
  return { ...route, nonce, sealed: gcm(aesKey(secrets, route), nonce).encrypt(bytes) };
}

/** Older encryption: X25519, then AES-256-GCM. */
export function sealOlder(bytes: Bytes, to: PublicKeys) {
  const me = x25519.keygen();
  const secret = x25519.getSharedSecret(me.secretKey, to.x25519);
  return seal(bytes, [secret], { to: { x25519: to.x25519 }, from: me.publicKey });
}

/** Quantum-safe encryption: X25519MLKEM768, then AES-256-GCM. The two secrets are joined the way browsers do it. */
export function sealSafe(bytes: Bytes, to: PublicKeys) {
  const me = x25519.keygen();
  const { cipherText, sharedSecret } = ml_kem768.encapsulate(to.mlkem);
  const secrets = [sharedSecret, x25519.getSharedSecret(me.secretKey, to.x25519)];
  return seal(bytes, secrets, { to, from: me.publicKey, capsule: cipherText });
}

/**
 * The pretend quantum computer. It gets a saved copy and the X25519 private key behind it, which is what a real one would
 * have to work out. Both kinds of copy go through these same lines. Returns null if the copy doesn't open.
 */
export function tryToOpen(saved: Saved, privateKey: Bytes) {
  const secret = x25519.getSharedSecret(privateKey, saved.from);
  try {
    return gcm(aesKey([secret], saved), saved.nonce).decrypt(saved.sealed);
  } catch {
    return null;
  }
}
