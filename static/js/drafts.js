import { appState } from './state.js';

export function draftKey(type) {
  return "interview-draft-" + appState.user?.id + "-" + appState.roomId + "-" + type;
}

export function readDraft(type) {
  try {
    return JSON.parse(localStorage.getItem(draftKey(type)));
  } catch {
    return null;
  }
}

export function saveDraft(type, value) {
  try {
    localStorage.setItem(draftKey(type), JSON.stringify(value));
  } catch {}
}

const savesInFlight = new Set();

export async function syncDraft(type, value, send) {
  const key = draftKey(type);
  if (savesInFlight.has(key)) throw new Error("正在保存，请稍后再同步新修改");
  savesInFlight.add(key);
  try {
    await send();
    // Only acknowledge the exact value saved for this user, room and draft.
    const saved = JSON.stringify(value);
    try {
      const current = localStorage.getItem(key);
      if (current === saved) localStorage.removeItem(key);
      return current === null || current === saved;
    } catch {
      return false;
    }
  } finally {
    savesInFlight.delete(key);
  }
}
