import test, { beforeEach } from "node:test";
import assert from "node:assert/strict";
import { appState, newClientId } from "../static/js/state.js";
import { readDraft, saveDraft, syncDraft } from "../static/js/drafts.js";
import { answerBlockReason } from "../static/js/questions.js";

beforeEach(() => {
  const store = new Map();
  globalThis.localStorage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
    removeItem: (key) => store.delete(key),
  };
  appState.user = { id: 4 };
  appState.roomId = 1;
});

function deferredSave() {
  let finish;
  const response = new Promise((resolve) => { finish = resolve; });
  return { send: () => response, finish };
}

test("a note edited during a save remains a draft after the response", async () => {
  const first = { content: "first" }, latest = { content: "latest" };
  const delay = deferredSave();
  saveDraft("note", first);
  const saving = syncDraft("note", first, delay.send);
  saveDraft("note", latest);
  delay.finish();
  assert.equal(await saving, false);
  assert.deepEqual(readDraft("note"), latest);
});

test("acknowledging a score leaves the other candidate, account and room untouched", async () => {
  const a = { values: [71] }, b = { values: [93] };
  const delay = deferredSave();
  saveDraft("score-1", a);
  const saving = syncDraft("score-1", a, delay.send);
  saveDraft("score-2", b);
  appState.user = { id: 5 };
  saveDraft("score-1", b);
  appState.roomId = 2;
  saveDraft("score-1", b);
  delay.finish();
  assert.equal(await saving, true);
  assert.deepEqual(readDraft("score-1"), b);
  appState.roomId = 1;
  assert.deepEqual(readDraft("score-1"), b);
  appState.user = { id: 4 };
  assert.equal(readDraft("score-1"), null);
  assert.deepEqual(readDraft("score-2"), b);
});

test("overlapping saves for one score cannot reorder its writes", async () => {
  const old = { values: [70] }, updated = { values: [80] };
  const delay = deferredSave();
  saveDraft("score-1", old);
  const pending = syncDraft("score-1", old, delay.send);
  saveDraft("score-1", updated);
  let sent = false;
  await assert.rejects(syncDraft("score-1", updated, () => { sent = true; }));
  assert.equal(sent, false);
  delay.finish();
  assert.equal(await pending, false);
  assert.equal(await syncDraft("score-1", updated, async () => {}), true);
  assert.equal(readDraft("score-1"), null);
});

test("a failed save keeps the draft and permits a retry", async () => {
  const entry = { content: "retry" };
  saveDraft("note", entry);
  await assert.rejects(syncDraft("note", entry, async () => { throw Error("offline"); }));
  assert.deepEqual(readDraft("note"), entry);
  assert.equal(await syncDraft("note", entry, async () => {}), true);
  assert.equal(readDraft("note"), null);
});

test("plain HTTP can generate distinct valid presence identifiers", () => {
  const original = Object.getOwnPropertyDescriptor(globalThis, "crypto");
  const getRandomValues = globalThis.crypto.getRandomValues.bind(globalThis.crypto);
  Object.defineProperty(globalThis, "crypto", { configurable: true, value: { getRandomValues } });
  try {
    const ids = Array.from({ length: 100 }, newClientId);
    assert.ok(ids.every((id) => /^[0-9a-f]{32}$/.test(id)));
    assert.equal(new Set(ids).size, ids.length);
  } finally {
    Object.defineProperty(globalThis, "crypto", original);
  }
});

test("answer submission follows the displayed question, pause and deadline", () => {
  const room = { status: "active", current_question: 0, paused: false };
  appState.roomData = { room, questions: [{ id: 7 }, { id: 8 }] };
  appState.deadlineLocal = Date.now() + 60_000;
  assert.equal(answerBlockReason(7), "");
  room.paused = true;
  assert.ok(answerBlockReason(7));
  room.paused = false;
  assert.equal(answerBlockReason(7), "");
  room.current_question = 1;
  assert.ok(answerBlockReason(7));
  assert.equal(answerBlockReason(8), "");
  appState.deadlineLocal = Date.now() - 100;
  assert.ok(answerBlockReason(8));
});
