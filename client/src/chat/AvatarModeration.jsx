import { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { Avatar, PersonName } from './ChatUI.jsx';

// Сурагч: бусдын зохисгүй профайл зургийг админд мэдээлэх (чатын профайл цонхонд).
export function AvatarReportAction({ person }) {
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(false);
  if (!person?.avatarAt) return null;
  if (sent) return <p className="ch-avatar-report-sent" role="status">Зургийн мэдээллийг админд илгээлээ.</p>;
  if (!open) return <button type="button" className="ch-link-button" onClick={() => setOpen(true)}>Профайл зургийг мэдээлэх</button>;
  async function submit(event) {
    event.preventDefault();
    setBusy(true); setError('');
    try {
      await api(`/avatars/${encodeURIComponent(person.id)}/report`, { method: 'POST', body: { reason } });
      setSent(true);
    } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  }
  return (
    <form className="ch-avatar-report" onSubmit={submit}>
      <label className="ch-report-label">Яагаад зохисгүй вэ?<textarea required minLength={3} maxLength={300} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
      <div className="ch-row-actions">
        <button className="ch-primary" disabled={busy}>{busy ? 'Илгээж байна…' : 'Мэдээлэх'}</button>
        <button type="button" className="ch-secondary" disabled={busy} onClick={() => setOpen(false)}>Болих</button>
      </div>
      {error && <p className="ch-error" role="alert">{error}</p>}
    </form>
  );
}

// Админ: зургийг устгах, дахин оруулахыг хаах/нээх (чатын профайл цонхонд).
export function AvatarAdminActions({ person, onUpdated }) {
  const [state, setState] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api(`/avatars/${encodeURIComponent(person.id)}/moderation`).then((result) => { if (active) setState(result); }).catch((failure) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, [person.id]);
  async function run(request, apply) {
    setBusy(true); setError('');
    try { const result = await request(); setState((current) => apply(current, result)); }
    catch (failure) { setError(failure.message); } finally { setBusy(false); }
  }
  const remove = (lock) => run(() => api(`/avatars/${encodeURIComponent(person.id)}`, { method: 'DELETE', body: { lock } }), (current) => {
    onUpdated?.({ ...person, avatarAt: null });
    return { ...current, avatarAt: null, reports: 0, locked: lock || current.locked };
  });
  const setLock = (locked) => run(() => api(`/avatars/${encodeURIComponent(person.id)}/lock`, { method: 'PUT', body: { locked } }), (current) => ({ ...current, locked }));
  return (
    <section className="ch-admin-actions ch-avatar-admin" aria-label="Профайл зургийн удирдлага">
      <h3>Профайл зураг</h3>
      {!state && !error && <p role="status">Шалгаж байна…</p>}
      {state && <p className="ch-subtle">{state.avatarAt ? 'Зурагтай' : 'Зураггүй'}{state.reports ? ` · ${state.reports} мэдээлэл` : ''}{state.locked ? ' · Зураг оруулах хаалттай' : ''}</p>}
      {state && (
        <div className="ch-dialog-actions">
          {state.avatarAt && <button type="button" className="ch-secondary" disabled={busy} onClick={() => remove(false)}>Зургийг устгах</button>}
          {state.avatarAt && !state.locked && <button type="button" className="ch-secondary" disabled={busy} onClick={() => remove(true)}>Устгаад хаах</button>}
          {(!state.avatarAt || state.locked) && <button type="button" className="ch-secondary" disabled={busy} onClick={() => setLock(!state.locked)}>{state.locked ? 'Зураг оруулахыг нээх' : 'Зураг оруулахыг хаах'}</button>}
        </div>
      )}
      {error && <p className="ch-error" role="alert">{error}</p>}
    </section>
  );
}

// Админ: мэдээлэгдсэн профайл зургууд (чатын "Мэдээлэл" хэсэг).
export function AvatarReportList() {
  const [reports, setReports] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    api('/avatars/reports').then((result) => { if (active) setReports(result.reports); }).catch((failure) => { if (active) setError(failure.message); });
    return () => { active = false; };
  }, []);
  async function act(request, targetId, reportId) {
    setBusy(true); setError('');
    try {
      await request();
      setReports((current) => current.filter((report) => (targetId ? report.target.id !== targetId : report.id !== reportId)));
    } catch (failure) { setError(failure.message); } finally { setBusy(false); }
  }
  if (error) return <p className="ch-error" role="alert">{error}</p>;
  if (!reports?.length) return null;
  return (
    <div className="ch-avatar-reports">
      <h3 className="ch-avatar-reports-title">Профайл зургийн мэдээлэл</h3>
      {reports.map((report) => (
        <article className="ch-report-card ch-avatar-report-card" key={report.id}>
          <div className="ch-avatar-report-who"><Avatar person={report.target} /><strong><PersonName person={report.target} /></strong></div>
          <p>{report.reason}</p>
          <small>Мэдээлсэн: <PersonName person={report.reporter} /></small>
          <div className="ch-row-actions">
            <button className="ch-secondary" disabled={busy} onClick={() => act(() => api(`/avatars/${encodeURIComponent(report.target.id)}`, { method: 'DELETE', body: { lock: false } }), report.target.id)}>Зургийг устгах</button>
            <button className="ch-secondary" disabled={busy} onClick={() => act(() => api(`/avatars/${encodeURIComponent(report.target.id)}`, { method: 'DELETE', body: { lock: true } }), report.target.id)}>Устгаад хаах</button>
            <button className="ch-secondary" disabled={busy} onClick={() => act(() => api(`/avatars/reports/${encodeURIComponent(report.id)}`, { method: 'PUT' }), null, report.id)}>Зөрчилгүй</button>
          </div>
        </article>
      ))}
    </div>
  );
}
