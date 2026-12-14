import test from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { AVATAR_SIZE, AvatarError, processAvatar } from '../src/services/avatar.js';

const photo = (width, height, format = 'jpeg') => sharp({ create: { width, height, channels: 3, background: { r: 200, g: 120, b: 40 } } })[format]().toBuffer();

test('avatar is re-encoded to a 256×256 WebP', async () => {
  const output = await processAvatar(await photo(900, 600));
  const meta = await sharp(output).metadata();
  assert.equal(meta.format, 'webp');
  assert.equal(meta.width, AVATAR_SIZE);
  assert.equal(meta.height, AVATAR_SIZE);
  assert.ok(output.length < 40_000);
});

test('EXIF metadata (GPS location, device) is stripped', async () => {
  const withExif = await sharp(await photo(400, 400)).withExif({ IFD0: { Make: 'PhoneMaker', Model: 'SecretPhone' }, IFD3: { GPSLatitudeRef: 'N', GPSLatitude: '47/1 55/1 0/1' } }).jpeg().toBuffer();
  assert.ok((await sharp(withExif).metadata()).exif, 'fixture should carry EXIF');
  const output = await processAvatar(withExif);
  const meta = await sharp(output).metadata();
  assert.equal(meta.exif, undefined);
  assert.equal(meta.xmp, undefined);
  assert.ok(!output.includes(Buffer.from('SecretPhone')));
});

test('PNG and WebP inputs are accepted', async () => {
  for (const format of ['png', 'webp']) {
    const meta = await sharp(await processAvatar(await photo(300, 500, format))).metadata();
    assert.equal(meta.format, 'webp');
  }
});

test('SVG, GIF, text and empty files are rejected', async () => {
  const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"><script>alert(1)</script><rect width="10" height="10"/></svg>');
  const gif = await sharp({ create: { width: 4, height: 4, channels: 3, background: '#000' } }).gif().toBuffer();
  for (const input of [svg, gif, Buffer.from('not an image at all'), Buffer.alloc(0)]) {
    await assert.rejects(processAvatar(input), AvatarError);
  }
});

test('oversized uploads and decompression bombs are rejected', async () => {
  await assert.rejects(processAvatar(Buffer.alloc(2 * 1024 * 1024 + 1, 1)), /2MB/);
  const huge = await sharp({ create: { width: 6000, height: 5000, channels: 3, background: '#fff' } }).png({ compressionLevel: 9 }).toBuffer();
  assert.ok(huge.length < 2 * 1024 * 1024, 'fixture compresses small');
  await assert.rejects(processAvatar(huge), AvatarError);
});
