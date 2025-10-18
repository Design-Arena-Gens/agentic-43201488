"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Button from "@/components/Button";
import { NostrClient, type Message, parsePubkey } from "@/lib/nostr";
import { addContact, loadContacts, removeContact, saveContacts, shortPubkey, type StoredContact } from "@/lib/contacts";

function useNostrClient() {
  const [client, setClient] = useState<NostrClient | null>(null);
  useEffect(() => {
    const existing = NostrClient.fromStored();
    const c = existing ?? new NostrClient();
    if (!existing) c.persist();
    setClient(c);
  }, []);
  return client;
}

export default function Home() {
  const client = useNostrClient();
  const [contacts, setContacts] = useState<StoredContact[]>([]);
  const [active, setActive] = useState<string | null>(null); // pubkeyHex
  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [newAlias, setNewAlias] = useState("");
  const [newPubkey, setNewPubkey] = useState("");
  const unsubscribeRef = useRef<null | (() => void)>(null);

  const profile = client?.getProfile();

  useEffect(() => {
    setContacts(loadContacts());
  }, []);

  const canChat = useMemo(() => Boolean(active && active.length === 64), [active]);

  useEffect(() => {
    if (!client || !canChat || !active) return;
    if (unsubscribeRef.current) unsubscribeRef.current();
    setMessages([]);
    client
      .listDirectMessages(active, (m) => {
        setMessages((prev) => {
          const exists = prev.some((p) => p.id === m.id);
          return exists ? prev : [...prev, m].sort((a, b) => a.createdAt - b.createdAt);
        });
      })
      .then((unsub) => (unsubscribeRef.current = unsub));
    return () => {
      if (unsubscribeRef.current) unsubscribeRef.current();
    };
  }, [client, active, canChat]);

  async function send() {
    if (!client || !canChat || !input.trim() || !active) return;
    await client.sendDirectMessage(active, input.trim());
    setInput("");
  }

  function handleAddContact() {
    const hex = parsePubkey(newPubkey);
    if (!hex) return;
    const updated = addContact(contacts, { pubkeyHex: hex, alias: newAlias || shortPubkey(hex), createdAt: Date.now() });
    setContacts(updated);
    saveContacts(updated);
    setNewAlias("");
    setNewPubkey("");
    if (!active) setActive(hex);
  }

  function handleRemoveContact(pubkeyHex: string) {
    const updated = removeContact(contacts, pubkeyHex);
    setContacts(updated);
    saveContacts(updated);
    if (active === pubkeyHex) setActive(updated[0]?.pubkeyHex ?? null);
  }

  function rotateKeys() {
    if (!client) return;
    client.rotateKeys();
  }

  const activeContact = contacts.find((c) => c.pubkeyHex === active) || null;

  return (
    <div className="grid h-dvh grid-cols-[var(--sidebar-width)_1fr]">
      <aside className="flex flex-col border-r border-slate-200">
        <div className="border-b border-slate-200 p-4">
          <div className="mb-1 text-xs font-semibold uppercase text-slate-500">You</div>
          <div className="mb-1 truncate text-sm font-medium">{profile?.displayName}</div>
          <div className="break-all text-xs text-slate-500">{client?.getNpub()}</div>
          <div className="mt-2">
            <Button className="w-full" onClick={rotateKeys}>Rotate Keys</Button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-2">
          <div className="px-2 text-xs font-semibold uppercase text-slate-500">Contacts</div>
          <div className="mt-2 space-y-1">
            {contacts.map((c) => (
              <div
                key={c.pubkeyHex}
                className={`group flex cursor-pointer items-center justify-between rounded-md px-2 py-2 text-sm hover:bg-slate-100 ${
                  active === c.pubkeyHex ? "bg-slate-100" : ""
                }`}
                onClick={() => setActive(c.pubkeyHex)}
              >
                <div>
                  <div className="font-medium">{c.alias}</div>
                  <div className="text-xs text-slate-500">{shortPubkey(c.pubkeyHex)}</div>
                </div>
                <button
                  className="invisible ml-2 rounded px-1.5 py-0.5 text-xs text-slate-500 ring-1 ring-slate-300 group-hover:visible hover:bg-white"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleRemoveContact(c.pubkeyHex);
                  }}
                  aria-label="Remove contact"
                >
                  ×
                </button>
              </div>
            ))}
          </div>
        </div>

        <div className="border-t border-slate-200 p-3">
          <div className="text-xs font-semibold uppercase text-slate-500">Add contact</div>
          <input
            className="mt-2 w-full rounded-md border border-slate-300 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
            placeholder="Alias"
            value={newAlias}
            onChange={(e) => setNewAlias(e.target.value)}
          />
          <input
            className="mt-2 w-full rounded-md border border-slate-300 p-2 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
            placeholder="npub or hex pubkey"
            value={newPubkey}
            onChange={(e) => setNewPubkey(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") handleAddContact();
            }}
          />
          <Button className="mt-2 w-full" onClick={handleAddContact} disabled={!parsePubkey(newPubkey)}>
            Add Contact
          </Button>
        </div>
      </aside>

      <main className="flex h-full flex-col">
        <header className="flex items-center justify-between border-b border-slate-200 p-4">
          <div>
            <div className="text-sm font-semibold">Direct Message</div>
            <div className="text-xs text-slate-500">
              {activeContact ? `${activeContact.alias} (${shortPubkey(activeContact.pubkeyHex)})` : "Select or add a contact"}
            </div>
          </div>
          <div className="text-xs text-slate-500">{messages.length} messages</div>
        </header>
        <div className="flex-1 overflow-y-auto p-4">
          <div className="mx-auto max-w-3xl space-y-3">
            {messages.map((m) => {
              const mine = m.sender === profile?.pk;
              return (
                <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div className={`max-w-[70%] rounded-lg px-3 py-2 text-sm shadow ${mine ? "bg-slate-900 text-white" : "bg-slate-100"}`}>
                    <div className="whitespace-pre-wrap break-words">{m.content}</div>
                    <div className="mt-1 text-[10px] opacity-60">{new Date(m.createdAt).toLocaleTimeString()}</div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
        <div className="border-t border-slate-200 p-4">
          <div className="mx-auto flex max-w-3xl gap-2">
            <input
              className="flex-1 rounded-md border border-slate-300 p-3 text-sm focus:outline-none focus:ring-2 focus:ring-slate-400"
              placeholder={active ? "Type a message" : "Select a contact"}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey) {
                  e.preventDefault();
                  send();
                }
              }}
            />
            <Button onClick={send} disabled={!active || !input.trim()}>Send</Button>
          </div>
        </div>
      </main>
    </div>
  );
}
