import { useRef, useState } from 'react';
import { collectBackup, isFullBackup, restoreBackup, summarize, summaryText, type FullBackup } from '../sync/backup';
import { useSync } from '../sync/SyncProvider';
import { download, todayStamp } from '../util/files';

const when = (ms: number) => new Date(ms).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });

const ORIGIN = typeof location !== 'undefined' ? location.origin : '';

/** The little cloud in the header: sync state at a glance, click to sync or reconnect. */
export function SyncBadge({ onOpen }: { onOpen: () => void }) {
  const s = useSync();
  if (s.status === 'off') return null;
  const [label, cls, title] =
    s.status === 'syncing' ? ['Syncing…', 'busy', 'Saving to Google Drive'] :
    s.status === 'conflict' ? ['Choose a copy', 'warn', 'Google Drive and this browser both changed: pick which to keep'] :
    s.status === 'error' ? ['Sync problem', 'bad', s.message] :
    s.status === 'signed-out' ? ['Sync with Drive', 'warn', 'Click to sign in to Google and sync (needed once each visit)'] :
    s.dirty ? ['Not synced yet', 'busy', 'Changes will be saved to Google Drive in a few seconds'] :
    ['Synced', 'ok', s.memo ? `Synced with Google Drive ${when(s.memo.at)}` : 'Synced'];
  return (
    <button className={'sync-badge ' + cls} title={title} onClick={() => (s.status === 'conflict' || s.status === 'error' ? onOpen() : void s.connect())}>
      <span aria-hidden>☁</span> {label}
    </button>
  );
}

function Steps() {
  return (
    <ol className="setup-steps">
      <li>Open <a href="https://console.cloud.google.com/projectcreate" target="_blank" rel="noreferrer">Google Cloud Console</a> with your Google account and create a project (any name, e.g. “W101 calculator”).</li>
      <li>In <a href="https://console.cloud.google.com/apis/library/drive.googleapis.com" target="_blank" rel="noreferrer">APIs &amp; Services → Library</a>, find <b>Google Drive API</b> and click <b>Enable</b>.</li>
      <li>Open <a href="https://console.cloud.google.com/auth/overview" target="_blank" rel="noreferrer">Google Auth Platform</a> and click <b>Get started</b>: give the app a name and your email, pick <b>External</b>, and finish.</li>
      <li>Under <b>Audience</b>, add your own Gmail address (and anyone else who’ll use it) as a <b>test user</b>.</li>
      <li>Under <b>Clients</b>, click <b>Create client</b>, choose <b>Web application</b>, and under <b>Authorized JavaScript origins</b> add <code>{ORIGIN}</code>. Create it.</li>
      <li>Copy the <b>Client ID</b> (it ends in <code>.apps.googleusercontent.com</code>) and paste it below. It isn’t a password, so it’s fine to share.</li>
    </ol>
  );
}

/** Backup & sync for everything: one file, or Google Drive. */
export function BackupPanel() {
  const s = useSync();
  const file = useRef<HTMLInputElement>(null);
  const [idDraft, setIdDraft] = useState(s.clientId);
  const [setup, setSetup] = useState(!s.clientId);
  const [pending, setPending] = useState<FullBackup | null>(null);
  const [err, setErr] = useState('');
  const mine = summarize(collectBackup());

  const read = async (f: File) => {
    try {
      const raw = JSON.parse(await f.text());
      if (!isFullBackup(raw)) throw new Error('not a full backup');
      setPending(raw); setErr('');
    } catch {
      setErr('That file isn’t a full backup from this app. (Pet or gear backups load on their own tabs.)');
    }
  };

  return (
    <section className="card backup-panel">
      <h2>Backup &amp; sync</h2>
      <p className="hint">Everything is saved in this browser: your characters and their stats, decks, spells, enemies, presets, pets and gear. Back it all up in one file, or sync it with Google Drive to use the same data on several PCs.</p>
      <p className="hint">This browser has {summaryText(mine)}.</p>

      <h3>Google Drive sync</h3>
      {s.status === 'off' ? (
        <>
          {!s.clientId || setup ? (
            <>
              {!s.builtIn && <p className="hint">Google needs a free “client ID” to let this page save to your Drive. Setting one up takes about five minutes, once:</p>}
              {!s.builtIn && <Steps />}
              <div className="row gap wrap">
                <input className="grow" value={idDraft} placeholder="Client ID, e.g. 1234…apps.googleusercontent.com" aria-label="Google client ID" onChange={(e) => setIdDraft(e.target.value)} />
                <button className="small" disabled={!idDraft.trim() || idDraft.trim() === s.clientId} onClick={() => { s.setClientId(idDraft); setSetup(false); }}>Save client ID</button>
              </div>
            </>
          ) : (
            <p className="hint">Client ID: <code>{s.clientId.slice(0, 18)}…</code> <button className="mini ghost" onClick={() => setSetup(true)}>Change</button></p>
          )}
          {s.clientId && <button className="primary" onClick={() => void s.connect()}>Connect Google Drive</button>}
          <p className="hint">The app only gets its own hidden folder in your Drive: it can’t see or change your other files.</p>
        </>
      ) : (
        <>
          <div className="row gap wrap">
            <span className={'sync-state ' + s.status}>
              {s.status === 'syncing' ? 'Syncing…' : s.status === 'signed-out' ? 'Signed out: click Sync now to continue' : s.status === 'conflict' ? 'Waiting for you to choose a copy' : s.status === 'error' ? 'Something went wrong' : s.dirty ? 'Changes not synced yet' : 'Up to date'}
            </span>
            {s.memo && <span className="hint">Last synced {when(s.memo.at)}</span>}
            <span className="grow" />
            <button className="small primary" onClick={() => void s.syncNow()} disabled={s.status === 'syncing'}>Sync now</button>
            <label className="check small" title="Save to Drive a few seconds after you change something, and load newer data from Drive when you come back to the page"><input type="checkbox" checked={s.auto} onChange={(e) => s.setAuto(e.target.checked)} /> Sync automatically</label>
            <button className="small ghost" onClick={() => { if (confirm('Stop syncing this browser with Google Drive? Nothing is deleted.')) s.disconnect(); }}>Disconnect</button>
          </div>
          <p className="hint">Google signs you out of this page when you close it, so click <b>Sync with Drive</b> at the top once each time you open the calculator. After that it keeps itself up to date.</p>
        </>
      )}
      {s.message && <p className="warn-text">{s.message}</p>}
      {s.conflict && (
        <div className="conflict-box">
          <p><b>Google Drive and this browser both have changes.</b> Pick which to keep: the other is replaced.</p>
          <div className="row gap wrap">
            <div className="conflict-side">
              <b>Google Drive</b>
              <span className="hint">Saved {when(s.conflict.remote.saved)}</span>
              <span className="hint">{summaryText(summarize(s.conflict.remote))}</span>
              <button className="small" onClick={() => { if (confirm('Replace everything in this browser with the copy from Google Drive?')) s.takeRemote(); }}>Use Drive’s copy here</button>
            </div>
            <div className="conflict-side">
              <b>This browser</b>
              <span className="hint">{summaryText(mine)}</span>
              <button className="small" onClick={() => { if (confirm('Replace the copy on Google Drive with this browser’s data?')) void s.keepLocal(); }}>Keep this browser’s and save it to Drive</button>
            </div>
          </div>
          <p className="hint">Not sure? Download a backup file of this browser first (below).</p>
        </div>
      )}

      <h3>Backup file</h3>
      <div className="row gap wrap">
        <button className="small" onClick={() => download(`wizard101-calculator-backup-${todayStamp()}.json`, JSON.stringify(collectBackup(), null, 1))}>Download full backup (.json)</button>
        <button className="small" onClick={() => file.current?.click()}>Load a full backup…</button>
        <input ref={file} type="file" accept=".json,application/json" hidden onChange={(e) => { const f = e.target.files?.[0]; if (f) void read(f); e.target.value = ''; }} />
      </div>
      <p className="hint">Without Google sign-in: if you use Google Drive for desktop, save the backup into your Drive folder on one PC and load it on the other.</p>
      {err && <p className="warn-text">{err}</p>}
      {pending && (
        <div className="row gap wrap import-ask">
          <span>Backup from {when(pending.saved)}: {summaryText(summarize(pending))}.</span>
          <button className="small danger" onClick={() => { if (confirm('Replace everything in this browser with this backup?')) { restoreBackup(pending); location.reload(); } }}>Replace everything with it</button>
          <button className="small ghost" onClick={() => setPending(null)}>Cancel</button>
        </div>
      )}
    </section>
  );
}
