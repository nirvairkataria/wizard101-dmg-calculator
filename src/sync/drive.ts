/** Google Drive sync: the backup lives in the app's own hidden folder in your Drive (appDataFolder). */

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
export const FILE_NAME = 'w101-calculator-backup.json';
const API = 'https://www.googleapis.com/drive/v3';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3';

export interface RemoteFile { id: string; modifiedTime: string }

interface TokenResponse { access_token?: string; expires_in?: number; error?: string; error_description?: string }
interface TokenClient { requestAccessToken: (o?: { prompt?: string }) => void; callback: (r: TokenResponse) => void }
declare global {
  interface Window {
    google?: { accounts: { oauth2: {
      initTokenClient: (c: { client_id: string; scope: string; callback: (r: TokenResponse) => void; error_callback?: (e: { type: string; message?: string }) => void }) => TokenClient;
      revoke: (token: string, done?: () => void) => void;
    } } };
  }
}

let gisLoading: Promise<void> | null = null;
/** Load Google's sign-in script (once). */
export function loadGis(): Promise<void> {
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  gisLoading ??= new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => { gisLoading = null; reject(new Error('Could not load Google sign-in. Check your connection or ad blocker.')); };
    document.head.appendChild(s);
  });
  return gisLoading;
}

export interface Token { value: string; expires: number }

/** Ask Google for access (a popup the first time; must follow a click). */
export async function getToken(clientId: string, prompt: '' | 'consent' = ''): Promise<Token> {
  await loadGis();
  return new Promise((resolve, reject) => {
    const client = window.google!.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      callback: (r) => (r.access_token ? resolve({ value: r.access_token, expires: Date.now() + ((r.expires_in ?? 3600) - 60) * 1000 }) : reject(new Error(r.error_description || r.error || 'Google sign-in failed'))),
      error_callback: (e) => reject(new Error(e.type === 'popup_closed' ? 'The Google window was closed.' : e.type === 'popup_failed_to_open' ? 'The browser blocked the Google popup: allow popups for this site.' : e.message || e.type)),
    });
    client.requestAccessToken({ prompt });
  });
}

export function revoke(token: string) {
  window.google?.accounts.oauth2.revoke(token);
}

export class DriveError extends Error {
  constructor(message: string, public status: number) { super(message); }
}

async function call(token: string, url: string, init: RequestInit = {}): Promise<Response> {
  const r = await fetch(url, { ...init, headers: { ...(init.headers ?? {}), Authorization: `Bearer ${token}` } });
  if (!r.ok) {
    let msg = `${r.status} ${r.statusText}`;
    try { msg = (await r.json()).error?.message ?? msg; } catch { /* not json */ }
    throw new DriveError(r.status === 401 ? 'Google access ran out: connect again.' : `Google Drive: ${msg}`, r.status);
  }
  return r;
}

export async function findFile(token: string): Promise<RemoteFile | null> {
  const q = encodeURIComponent(`name='${FILE_NAME}' and trashed=false`);
  const r = await call(token, `${API}/files?spaces=appDataFolder&q=${q}&fields=files(id,modifiedTime)&orderBy=modifiedTime desc&pageSize=5`);
  const files = ((await r.json()).files ?? []) as RemoteFile[];
  return files[0] ?? null;
}

export async function readFile(token: string, id: string): Promise<unknown> {
  const r = await call(token, `${API}/files/${id}?alt=media`);
  return r.json();
}

/** Save the backup (a new file the first time). */
export async function writeFile(token: string, body: string, id?: string): Promise<RemoteFile> {
  if (id) {
    const r = await call(token, `${UPLOAD}/files/${id}?uploadType=media&fields=id,modifiedTime`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body });
    return r.json();
  }
  const boundary = 'w101' + Math.random().toString(36).slice(2);
  const meta = JSON.stringify({ name: FILE_NAME, parents: ['appDataFolder'], mimeType: 'application/json' });
  const multipart = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: application/json\r\n\r\n${body}\r\n--${boundary}--`;
  const r = await call(token, `${UPLOAD}/files?uploadType=multipart&fields=id,modifiedTime`, { method: 'POST', headers: { 'Content-Type': `multipart/related; boundary=${boundary}` }, body: multipart });
  return r.json();
}
