import { useState } from 'react';
import { API_BASE } from '../api/client.js';

// Зургийн URL нь avatarAt-аар хувилбарлагдана: зураг солигдоход URL өөрчлөгдөж cache шинэчлэгдэнэ.
export function avatarSrc(person) {
  if (!person?.id || !person.avatarAt) return null;
  const version = Date.parse(person.avatarAt);
  return `${API_BASE}/avatars/${encodeURIComponent(person.id)}?v=${Number.isFinite(version) ? version : 0}`;
}

// Профайл зураг, эсвэл зураггүй/ачаалагдахгүй үед нэрийн эхний үсэг.
// className нь хэмжээ, хэлбэрийг (ch-avatar, ad-avatar, pf-avatar…) тодорхойлно.
export default function PersonAvatar({ person, className = '', initial, children }) {
  const src = avatarSrc(person);
  const [failed, setFailed] = useState(null);
  const showPhoto = Boolean(src) && failed !== src;
  const letter = initial ?? (person?.name?.trim().slice(0, 1) || '?');
  return (
    <span className={className + (showPhoto ? ' has-photo' : '')} aria-hidden="true">
      {showPhoto
        ? <img className="avatar-photo" src={src} alt="" loading="lazy" decoding="async" draggable="false" onError={() => setFailed(src)} />
        : letter}
      {children}
    </span>
  );
}
