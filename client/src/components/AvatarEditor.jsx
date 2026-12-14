import { useEffect, useRef, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import PersonAvatar from './PersonAvatar.jsx';
import './AvatarEditor.css';

const OUTPUT = 512; // server 256px болгоно — 2x чанартай илгээнэ
const MAX_FILE = 15 * 1024 * 1024; // утасны том зураг ч багтана (зөвхөн тайрсан 512px хэсэг илгээгдэнэ)
const MAX_ZOOM = 4;
const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function clampOffset(offset, image, zoom, size) {
  if (!image || !size) return offset;
  const base = size / Math.min(image.width, image.height);
  const limitX = Math.max(0, (image.width * base * zoom - size) / 2);
  const limitY = Math.max(0, (image.height * base * zoom - size) / 2);
  return { x: clamp(offset.x, -limitX, limitX), y: clamp(offset.y, -limitY, limitY) };
}

function cropToBlob(element, image, zoom, offset, size) {
  const scale = (size / Math.min(image.width, image.height)) * zoom;
  const side = size / scale;
  const sx = image.width / 2 + (-size / 2 - offset.x) / scale;
  const sy = image.height / 2 + (-size / 2 - offset.y) / scale;
  const canvas = document.createElement('canvas');
  canvas.width = OUTPUT; canvas.height = OUTPUT;
  const context = canvas.getContext('2d');
  context.fillStyle = '#ffffff'; // PNG-ийн тунгалаг хэсэг хар болохгүй
  context.fillRect(0, 0, OUTPUT, OUTPUT);
  context.imageSmoothingQuality = 'high';
  context.drawImage(element, sx, sy, side, side, 0, 0, OUTPUT, OUTPUT);
  return new Promise((resolve, reject) => canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Зургийг бэлтгэж чадсангүй.'))), 'image/jpeg', 0.9));
}

// Профайл зураг сонгох, тайрах, хадгалах, устгах цонх.
export default function AvatarEditor({ user, onClose }) {
  const { updateUser } = useAuth();
  const dialog = useRef(null);
  const input = useRef(null);
  const viewport = useRef(null);
  const imageElement = useRef(null);
  const pointers = useRef(new Map());
  const gesture = useRef(null);
  const [image, setImage] = useState(null); // { url, width, height }
  const [zoom, setZoom] = useState(1);
  const zoomRef = useRef(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [size, setSize] = useState(0);
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    // Дараагийн frame-д нээнэ: StrictMode-ийн давхар effect нээгээд шууд хааж (close event → onClose) унтраахгүй
    const element = dialog.current;
    const previous = document.activeElement;
    const frame = requestAnimationFrame(() => { if (element?.isConnected && !element.open) element.showModal(); });
    return () => { cancelAnimationFrame(frame); if (element?.open) element.close(); if (previous?.isConnected) previous.focus(); };
  }, []);
  useEffect(() => () => { if (image) URL.revokeObjectURL(image.url); }, [image]);
  useEffect(() => {
    const element = viewport.current;
    if (!element) return undefined;
    const measure = () => setSize(element.getBoundingClientRect().width);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [image]);
  // Хулганы дугуйгаар томруулах (passive биш listener — хуудас гүйлгэхгүй)
  useEffect(() => {
    const element = viewport.current;
    if (!element) return undefined;
    const onWheel = (event) => { event.preventDefault(); applyZoom((current) => current * Math.exp(-event.deltaY * 0.0015)); };
    element.addEventListener('wheel', onWheel, { passive: false });
    return () => element.removeEventListener('wheel', onWheel);
  });

  // Олон wheel/pinch үйл явдал нэг render-т ирж болох тул сүүлийн утгыг ref-д хадгална
  function applyZoom(next) {
    const value = clamp(typeof next === 'function' ? next(zoomRef.current) : next, 1, MAX_ZOOM);
    zoomRef.current = value;
    setZoom(value);
    setOffset((position) => clampOffset(position, image, value, size));
  }
  function moveTo(next) { setOffset(clampOffset(next, image, zoom, size)); }

  function pick(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setError('');
    if (!file.type.startsWith('image/')) return setError('Зөвхөн зураг сонгоно уу.');
    if (file.size > MAX_FILE) return setError('Зураг 15MB-аас бага байх ёстой.');
    const url = URL.createObjectURL(file);
    const probe = new Image();
    probe.onload = () => { setImage({ url, width: probe.naturalWidth, height: probe.naturalHeight }); zoomRef.current = 1; setZoom(1); setOffset({ x: 0, y: 0 }); };
    probe.onerror = () => { URL.revokeObjectURL(url); setError('Энэ зургийг уншиж чадсангүй. JPG эсвэл PNG зураг сонгоно уу.'); };
    probe.src = url;
  }

  function pointerDown(event) {
    event.currentTarget.setPointerCapture(event.pointerId);
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    startGesture();
  }
  function startGesture() {
    const points = [...pointers.current.values()];
    gesture.current = points.length >= 2
      ? { pinch: Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y), zoom, offset }
      : points.length === 1 ? { start: points[0], offset } : null;
  }
  function pointerMove(event) {
    if (!pointers.current.has(event.pointerId) || !gesture.current) return;
    pointers.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const points = [...pointers.current.values()];
    if (gesture.current.pinch && points.length >= 2) {
      const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
      applyZoom(gesture.current.zoom * (distance / gesture.current.pinch));
    } else if (gesture.current.start) {
      moveTo({ x: gesture.current.offset.x + event.clientX - gesture.current.start.x, y: gesture.current.offset.y + event.clientY - gesture.current.start.y });
    }
  }
  function pointerUp(event) {
    pointers.current.delete(event.pointerId);
    startGesture();
  }
  function keyDown(event) {
    const step = event.shiftKey ? 30 : 10;
    const moves = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    if (moves[event.key]) { event.preventDefault(); moveTo({ x: offset.x + moves[event.key][0], y: offset.y + moves[event.key][1] }); }
    else if (event.key === '+' || event.key === '=') { event.preventDefault(); applyZoom(zoom + 0.2); }
    else if (event.key === '-') { event.preventDefault(); applyZoom(zoom - 0.2); }
  }

  async function save() {
    if (!image || !imageElement.current || busy) return;
    setBusy(true); setError('');
    try {
      const blob = await cropToBlob(imageElement.current, image, zoom, offset, size);
      const formData = new FormData();
      formData.append('avatar', blob, 'avatar.jpg');
      const result = await api('/avatars/me', { method: 'PUT', formData, timeout: 30000 });
      updateUser({ ...user, avatarAt: result.avatarAt });
      onClose();
    } catch (failure) {
      setError(failure.message || 'Зураг хадгалж чадсангүй.');
      setBusy(false);
    }
  }
  async function remove() {
    if (busy) return;
    setBusy(true); setError('');
    try {
      await api('/avatars/me', { method: 'DELETE' });
      updateUser({ ...user, avatarAt: null });
      onClose();
    } catch (failure) {
      setError(failure.message || 'Зураг устгаж чадсангүй.');
      setBusy(false);
    }
  }

  const base = size && image ? size / Math.min(image.width, image.height) : 0;
  const hasPhoto = Boolean(user?.avatarAt);

  return (
    <dialog ref={dialog} className="av-dialog" aria-labelledby="av-title" onClose={onClose} onCancel={(event) => { if (busy) event.preventDefault(); }}>
      <header className="av-head">
        <h2 id="av-title">Профайл зураг</h2>
        <button type="button" className="av-close" aria-label="Хаах" disabled={busy} onClick={onClose}>×</button>
      </header>
      <input ref={input} type="file" accept="image/*" hidden onChange={pick} />

      {!image ? (
        <div className="av-start">
          <PersonAvatar person={user} className="av-current" initial={user?.name?.trim()[0]?.toLocaleUpperCase('mn-MN') || '?'} />
          <p>Нүүр тань тод харагдах зураг сонгоорой. Зураг чат дээр бусад суралцагчдад харагдана.</p>
          <div className="av-actions">
            <button type="button" className="av-primary" disabled={busy} onClick={() => input.current?.click()}>{hasPhoto ? 'Зураг солих' : 'Зураг сонгох'}</button>
            {hasPhoto && !confirmRemove && <button type="button" className="av-secondary" disabled={busy} onClick={() => setConfirmRemove(true)}>Зургийг устгах</button>}
          </div>
          {confirmRemove && (
            <div className="av-confirm" role="group" aria-label="Зураг устгах баталгаажуулалт">
              <span>Зургийг устгах уу? Оронд нь нэрийн эхний үсэг харагдана.</span>
              <div className="av-actions">
                <button type="button" className="av-danger" disabled={busy} onClick={remove}>{busy ? 'Устгаж байна…' : 'Тийм, устгах'}</button>
                <button type="button" className="av-secondary" disabled={busy} onClick={() => setConfirmRemove(false)}>Болих</button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <div className="av-crop">
          <div
            ref={viewport}
            className="av-viewport"
            tabIndex={0}
            aria-label="Зургийн байрлал. Сумаар зөөж, + болон − товчоор томруулна."
            onPointerDown={pointerDown}
            onPointerMove={pointerMove}
            onPointerUp={pointerUp}
            onPointerCancel={pointerUp}
            onKeyDown={keyDown}
          >
            {base > 0 && (
              <img
                ref={imageElement}
                src={image.url}
                alt=""
                draggable="false"
                style={{ width: image.width * base, height: image.height * base, transform: `translate(calc(-50% + ${offset.x}px), calc(-50% + ${offset.y}px)) scale(${zoom})` }}
              />
            )}
            <span className="av-mask" aria-hidden="true" />
          </div>
          <label className="av-zoom">
            <span aria-hidden="true">−</span>
            <input type="range" min="1" max={MAX_ZOOM} step="0.01" value={zoom} onChange={(event) => applyZoom(Number(event.target.value))} aria-label="Томруулах" />
            <span aria-hidden="true">+</span>
          </label>
          <p className="av-hint">Чирж байрлуулаад, гулсуулагч эсвэл хоёр хуруугаар томруулна.</p>
          <div className="av-actions">
            <button type="button" className="av-primary" disabled={busy || !base} onClick={save}>{busy ? 'Хадгалж байна…' : 'Хадгалах'}</button>
            <button type="button" className="av-secondary" disabled={busy} onClick={() => input.current?.click()}>Өөр зураг</button>
          </div>
        </div>
      )}

      {error && <p className="av-error" role="alert">{error}</p>}
      <p className="av-note">JPG, PNG, WebP · Байршил (GPS) зэрэг нэмэлт мэдээлэл автоматаар устгагдана.</p>
    </dialog>
  );
}
