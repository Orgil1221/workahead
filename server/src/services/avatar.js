// Профайл зураг боловсруулах.
// Хэрэглэгчийн илгээсэн файлд хэзээ ч итгэхгүй: зөвхөн JPEG/PNG/WebP-г уншиж, 256×256 WebP болгон
// ДАХИН кодлоно. Ингэснээр EXIF (утасны GPS байршил, төхөөрөмжийн мэдээлэл) устаж, зураг мэт
// харагдах хортой/polyglot файл саармагжина. SVG (script агуулж болно), GIF, HEIC зөвшөөрөхгүй.
import sharp from 'sharp';

export const AVATAR_SIZE = 256;
export const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
const ALLOWED_FORMATS = new Set(['jpeg', 'png', 'webp']);
const MAX_INPUT_PIXELS = 25_000_000; // decompression bomb-оос хамгаална (5000×5000)

export class AvatarError extends Error {
  constructor(message) {
    super(message);
    this.status = 400;
  }
}

export async function processAvatar(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length) throw new AvatarError('Зураг хоосон байна.');
  if (buffer.length > AVATAR_MAX_BYTES) throw new AvatarError('Зураг 2MB-аас бага байх ёстой.');
  const options = { limitInputPixels: MAX_INPUT_PIXELS, failOn: 'error' };
  let metadata;
  try {
    metadata = await sharp(buffer, options).metadata();
  } catch {
    throw new AvatarError('Энэ файлыг зураг гэж уншиж чадсангүй.');
  }
  if (!ALLOWED_FORMATS.has(metadata.format)) throw new AvatarError('Зөвхөн JPG, PNG, WebP зураг оруулна уу.');
  if (!metadata.width || !metadata.height || metadata.width * metadata.height > MAX_INPUT_PIXELS) throw new AvatarError('Зургийн хэмжээ хэт том байна.');
  try {
    return await sharp(buffer, { ...options, animated: false })
      .rotate() // EXIF чиглэлийг хэрэглээд (метадатаг дараа нь хасна)
      .resize(AVATAR_SIZE, AVATAR_SIZE, { fit: 'cover', position: 'centre' })
      .webp({ quality: 82, effort: 4 })
      .toBuffer(); // sharp анхдагчаар бүх метадатаг (EXIF, GPS, ICC, XMP) хасна
  } catch {
    throw new AvatarError('Зургийг боловсруулж чадсангүй. Өөр зураг сонгоно уу.');
  }
}

// Client-ийн <img> URL-ийн хувилбар — зураг солигдоход cache шинэчлэгдэнэ
export const avatarVersion = (avatarAt) => (avatarAt ? new Date(avatarAt).getTime() : null);
