export type StoredContact = {
  pubkeyHex: string;
  alias: string;
  createdAt: number;
};

const KEY = "nostr_contacts_v1";

export function loadContacts(): StoredContact[] {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as StoredContact[];
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((c) => typeof c?.pubkeyHex === "string" && typeof c?.alias === "string");
  } catch {
    return [];
  }
}

export function saveContacts(contacts: StoredContact[]) {
  localStorage.setItem(KEY, JSON.stringify(contacts));
}

export function addContact(contacts: StoredContact[], contact: StoredContact): StoredContact[] {
  const existing = contacts.find((c) => c.pubkeyHex === contact.pubkeyHex);
  if (existing) {
    existing.alias = contact.alias;
    return [...contacts];
  }
  return [...contacts, contact];
}

export function removeContact(contacts: StoredContact[], pubkeyHex: string): StoredContact[] {
  return contacts.filter((c) => c.pubkeyHex !== pubkeyHex);
}

export function shortPubkey(pubkeyHex: string, head = 6, tail = 6) {
  if (!pubkeyHex) return "";
  return `${pubkeyHex.slice(0, head)}…${pubkeyHex.slice(-tail)}`;
}
