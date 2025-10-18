import { generateSecretKey, getPublicKey, nip04, nip19, SimplePool, finalizeEvent, type EventTemplate } from "nostr-tools";

export type Contact = {
  pubkey: string;
  alias?: string;
};

export type Message = {
  id: string;
  sender: string;
  receiver: string;
  content: string;
  createdAt: number;
};

export type Profile = {
  sk: string; // hex
  pk: string; // hex
  displayName: string;
};

const RELAYS = [
  "wss://relay.damus.io",
  "wss://relay.snort.social",
  "wss://nos.lol",
];

export class NostrClient {
  private pool: SimplePool;
  private profile: Profile;

  constructor(profile?: Profile) {
    this.pool = new SimplePool();
    if (profile) {
      this.profile = profile;
    } else {
      const skBytes = generateSecretKey();
      const sk = toHex(skBytes);
      const pk = getPublicKey(skBytes);
      this.profile = { sk, pk, displayName: `user-${pk.slice(0, 8)}` };
    }
  }

  getProfile() {
    return this.profile;
  }

  getNpub() {
    return nip19.npubEncode(this.profile.pk);
  }

  static fromStored(): NostrClient | null {
    try {
      const raw = localStorage.getItem("nostr_profile");
      if (!raw) return null;
      const profile = JSON.parse(raw) as Profile;
      return new NostrClient(profile);
    } catch {
      return null;
    }
  }

  persist() {
    localStorage.setItem("nostr_profile", JSON.stringify(this.profile));
  }

  rotateKeys(displayName?: string) {
    const skBytes = generateSecretKey();
    const sk = toHex(skBytes);
    const pk = getPublicKey(skBytes);
    this.profile = { sk, pk, displayName: displayName ?? `user-${pk.slice(0, 8)}` };
    this.persist();
  }

  async sendDirectMessage(toPubkey: string, plaintext: string) {
    const { sk, pk } = this.profile;
    const created_at = Math.floor(Date.now() / 1000);
    const content = await nip04.encrypt(sk, toPubkey, plaintext);
    const template: EventTemplate = {
      kind: 4,
      created_at,
      content,
      tags: [["p", toPubkey]],
    };
    const signed = finalizeEvent(template, fromHex(sk));
    const pub = await this.pool.publish(RELAYS, signed as any);
    return pub;
  }

  async listDirectMessages(peerPubkey: string, onEvent: (m: Message) => void) {
    const { sk, pk } = this.profile;
    const since = Math.floor(Date.now() / 1000) - 60 * 60 * 24 * 7; // last 7 days
    const closer = this.pool.subscribeMany(RELAYS, [
      {
        kinds: [4],
        authors: [pk, peerPubkey],
        since,
        '#p': [pk, peerPubkey],
      } as any,
    ], {
      onevent: async (ev: any) => {
        try {
          const other = ev.pubkey === pk ? peerPubkey : ev.pubkey;
          const decrypted = await nip04.decrypt(sk, other, ev.content);
          const message: Message = {
            id: ev.id ?? `${ev.pubkey}-${ev.created_at}`,
            sender: ev.pubkey,
            receiver: other === peerPubkey ? pk : peerPubkey,
            content: decrypted,
            createdAt: (ev.created_at ?? 0) * 1000,
          };
          onEvent(message);
        } catch (e) {
          // ignore decrypt errors
        }
      },
    });

    return () => closer.close();
  }
}

function toHex(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function fromHex(hex: string): Uint8Array {
  const length = hex.length / 2;
  const out = new Uint8Array(length);
  for (let i = 0; i < length; i++) out[i] = parseInt(hex.substr(i * 2, 2), 16);
  return out;
}

export function parsePubkey(input: string): string | null {
  const value = input.trim();
  if (!value) return null;
  try {
    if (value.toLowerCase().startsWith("npub")) {
      const decoded = nip19.decode(value);
      if (decoded.type === "npub" && typeof decoded.data === "string") return decoded.data;
      if (decoded.type === "npub" && decoded.data && typeof (decoded as any).data === "object") {
        // Some decoders may return bytes
        const data: any = (decoded as any).data;
        if (data && data.length) return toHex(data);
      }
      return null;
    }
    // Assume hex
    return /^[0-9a-fA-F]{64}$/.test(value) ? value.toLowerCase() : null;
  } catch {
    return null;
  }
}
