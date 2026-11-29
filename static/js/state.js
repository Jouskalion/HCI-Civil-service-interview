export function newClientId() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  // getRandomValues is also available on the classroom's plain HTTP text entry.
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, "0")).join("");
}

export const appState = {
  user: null,
  csrf: "",
  dimensions: [],
  rooms: [],
  roomData: null,
  roomId: null,
  roomTimer: null,
  presenceTimer: null,
  clockTimer: null,
  routeGeneration: 0,
  loadedNote: false,
  questionKey: "",
  messagesKey: "",
  membersKey: "",
  selectedCandidate: null,
  deadlineLocal: 0,
  roomFilter: "all",
  stream: null,
  audioCtx: null,
  meterRAF: null,
  micPeak: 0,
  speakerPlayed: false,
  networkOkay: false,
  callActive: false,
  peers: new Map(),
  clientId: newClientId(),
  signalCursor: 0,
  pollBusy: false,
  pollErrors: 0,
  seenPeers: [],
  hadCall: false,
  scorePhase: "",
};
