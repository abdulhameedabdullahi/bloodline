interface PendingAmd {
  resolve: (answeredBy: string) => void;
  timer: ReturnType<typeof setTimeout>;
}

const pending = new Map<string, PendingAmd>();

/** Register a waiter for the async AMD callback on a given call SID. */
export function waitForAmd(callSid: string, timeoutMs = 4000): Promise<string> {
  return new Promise<string>(resolve => {
    const timer = setTimeout(() => {
      pending.delete(callSid);
      resolve('unknown');
    }, timeoutMs);
    pending.set(callSid, { resolve, timer });
  });
}

/** Called by the /voice/amd-status webhook to unblock the waiting relay. */
export function resolveAmd(callSid: string, answeredBy: string): void {
  const entry = pending.get(callSid);
  if (entry) {
    clearTimeout(entry.timer);
    pending.delete(callSid);
    entry.resolve(answeredBy);
  }
}
