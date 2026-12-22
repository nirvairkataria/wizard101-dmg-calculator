import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { collectBackup, fingerprint, isBlank, isFullBackup, planSync, restoreBackup, type FullBackup, type SyncMemo } from './backup';
import { findFile, getToken, readFile, revoke, writeFile, type RemoteFile, type Token } from './drive';

const SYNC_KEY = 'w101-sync';
/** A client ID built into the site (set VITE_GOOGLE_CLIENT_ID when building). */
const BUILT_IN_ID = (import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined) ?? '';

interface Saved { clientId?: string; memo?: SyncMemo | null; auto?: boolean; connected?: boolean }

export type SyncStatus = 'off' | 'signed-out' | 'idle' | 'syncing' | 'conflict' | 'error';

export interface SyncState {
  clientId: string;
  /** The ID comes with the site (nothing to set up). */
  builtIn: boolean;
  status: SyncStatus;
  message: string;
  memo: SyncMemo | null;
  auto: boolean;
  /** Drive and this browser both changed (or this browser never synced and has data). */
  conflict: { remote: FullBackup; file: RemoteFile } | null;
  /** Local changes not on Drive yet. */
  dirty: boolean;
}

interface SyncApi extends SyncState {
  setClientId: (id: string) => void;
  setAuto: (on: boolean) => void;
  /** Sign in (if needed) and sync. Call it from a click: Google opens a popup. */
  connect: () => Promise<void>;
  syncNow: () => Promise<void>;
  keepLocal: () => Promise<void>;
  takeRemote: () => void;
  disconnect: () => void;
}

function readSaved(): Saved {
  try { return JSON.parse(localStorage.getItem(SYNC_KEY) ?? '{}'); } catch { return {}; }
}

const Ctx = createContext<SyncApi | null>(null);

export function SyncProvider({ children }: { children: ReactNode }) {
  const saved = useRef(readSaved());
  const [clientId, setClientIdRaw] = useState(saved.current.clientId || BUILT_IN_ID);
  const [memo, setMemo] = useState<SyncMemo | null>(saved.current.memo ?? null);
  const [auto, setAutoRaw] = useState(saved.current.auto ?? true);
  const [connected, setConnected] = useState(!!saved.current.connected);
  const [status, setStatus] = useState<SyncStatus>(clientId ? (saved.current.connected ? 'signed-out' : 'off') : 'off');
  const [message, setMessage] = useState('');
  const [conflict, setConflict] = useState<SyncState['conflict']>(null);
  const [dirty, setDirty] = useState(false);
  const token = useRef<Token | null>(null);
  const busy = useRef(false);

  useEffect(() => {
    localStorage.setItem(SYNC_KEY, JSON.stringify({ clientId: clientId === BUILT_IN_ID ? undefined : clientId, memo, auto, connected } satisfies Saved));
  }, [clientId, memo, auto, connected]);

  const fresh = () => (token.current && token.current.expires > Date.now() ? token.current.value : null);

  const done = (file: RemoteFile) => {
    const m: SyncMemo = { hash: fingerprint(), fileId: file.id, remoteTime: file.modifiedTime, at: Date.now() };
    setMemo(m);
    saved.current.memo = m;
    return m;
  };

  const upload = async (t: string, fileId?: string) => {
    const file = await writeFile(t, JSON.stringify(collectBackup()), fileId);
    done(file);
    setDirty(false);
    setMessage('');
    setStatus('idle');
  };

  const download = (b: FullBackup, file: RemoteFile) => {
    restoreBackup(b);
    // Remember the sync against what's now stored, then load it.
    const m: SyncMemo = { hash: fingerprint(), fileId: file.id, remoteTime: file.modifiedTime, at: Date.now() };
    localStorage.setItem(SYNC_KEY, JSON.stringify({ ...readSaved(), memo: m, connected: true }));
    location.reload();
  };

  /** Compare with Drive and do what's needed. */
  const run = useCallback(async (t: string) => {
    if (busy.current) return;
    busy.current = true;
    setStatus('syncing');
    try {
      const remote = await findFile(t);
      const local = collectBackup();
      const plan = planSync(saved.current.memo ?? null, fingerprint(), remote, isBlank(local));
      if (plan === 'upload') await upload(t, remote?.id);
      else if (plan === 'download' || plan === 'conflict') {
        const data = await readFile(t, remote!.id);
        if (!isFullBackup(data)) throw new Error('The file on Google Drive isn’t a backup from this app.');
        if (plan === 'download') return download(data, remote!);
        setConflict({ remote: data, file: remote! });
        setStatus('conflict');
      } else {
        setDirty(false);
        setStatus('idle');
      }
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if ((e as { status?: number }).status === 401) { token.current = null; setStatus('signed-out'); } else setStatus('error');
      setMessage(msg);
    } finally {
      busy.current = false;
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const connect = async () => {
    if (!clientId) { setMessage('Add a Google client ID first.'); return; }
    try {
      setMessage('');
      let t = fresh();
      if (!t) {
        token.current = await getToken(clientId);
        t = token.current.value;
      }
      setConnected(true);
      await run(t);
    } catch (e) {
      setStatus(connected ? 'signed-out' : 'off');
      setMessage(e instanceof Error ? e.message : String(e));
    }
  };

  // Automatic sync: upload a few seconds after changes stop, and look for newer copies when you come back to the page.
  useEffect(() => {
    if (!auto || status === 'off' || status === 'conflict') return;
    let changedAt = 0;
    let last = fingerprint();
    const tick = () => {
      const now = fingerprint();
      const isDirty = !!saved.current.memo && now !== saved.current.memo.hash;
      setDirty(isDirty);
      if (now !== last) { last = now; changedAt = Date.now(); return; }
      const t = fresh();
      if (isDirty && t && changedAt && Date.now() - changedAt > 6000 && !busy.current) { changedAt = 0; void run(t); }
    };
    const focus = () => { const t = fresh(); if (t && !busy.current) void run(t); };
    const id = window.setInterval(tick, 2000);
    window.addEventListener('focus', focus);
    return () => { window.clearInterval(id); window.removeEventListener('focus', focus); };
  }, [auto, status, run]);

  // Notice expiry so the badge asks you to reconnect.
  useEffect(() => {
    if (status !== 'idle') return;
    const id = window.setInterval(() => { if (!fresh()) setStatus('signed-out'); }, 30000);
    return () => window.clearInterval(id);
  }, [status]);

  const api: SyncApi = {
    clientId, builtIn: !!BUILT_IN_ID && clientId === BUILT_IN_ID, status, message, memo, auto, conflict, dirty,
    setClientId: (id) => { setClientIdRaw(id.trim()); token.current = null; setStatus('off'); setConnected(false); },
    setAuto: setAutoRaw,
    connect,
    syncNow: connect,
    keepLocal: async () => {
      const t = fresh();
      if (!t || !conflict) return connect();
      setConflict(null);
      busy.current = true;
      setStatus('syncing');
      try { await upload(t, conflict.file.id); } catch (e) { setStatus('error'); setMessage(e instanceof Error ? e.message : String(e)); } finally { busy.current = false; }
    },
    takeRemote: () => { if (conflict) download(conflict.remote, conflict.file); },
    disconnect: () => {
      if (token.current) revoke(token.current.value);
      token.current = null;
      setConnected(false);
      setMemo(null);
      saved.current.memo = null;
      setConflict(null);
      setStatus('off');
      setMessage('');
    },
  };
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>;
}

export function useSync() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useSync outside SyncProvider');
  return v;
}
