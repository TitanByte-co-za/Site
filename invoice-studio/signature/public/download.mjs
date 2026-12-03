import { markHeight } from './branding.mjs';
import { svg } from './render.mjs';
const bytes = new TextEncoder();
export function saveFile(name, value, type = 'text/plain') {
  const blob = value instanceof Blob ? value : new Blob([value], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
export async function raster(
  doc,
  scale = 1,
  type = 'image/png',
  quality = 0.92,
  branded = true,
) {
  const image = new Image(),
    url = URL.createObjectURL(
      new Blob([svg(doc, { mark: branded })], { type: 'image/svg+xml' }),
    );
  try {
    image.src = url;
    await image.decode();
    const c = document.createElement('canvas');
    c.width = doc.width * scale;
    c.height = (doc.height + (branded ? markHeight : 0)) * scale;
    const ctx = c.getContext('2d');
    if (type === 'image/jpeg') {
      ctx.fillStyle = '#fff';
      ctx.fillRect(0, 0, c.width, c.height);
    }
    ctx.drawImage(image, 0, 0, c.width, c.height);
    return await new Promise((resolve, reject) =>
      c.toBlob(
        (blob) =>
          blob ? resolve(blob) : reject(Error('Image export failed.')),
        type,
        quality,
      ),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}
export async function zip(files) {
  const parts = [],
    central = [];
  let offset = 0,
    total = 0;
  const crc = (b) => {
    let n = 0xffffffff;
    for (const q of b) {
      n ^= q;
      for (let i = 0; i < 8; i++) n = (n >>> 1) ^ (n & 1 ? 0xedb88320 : 0);
    }
    return (n ^ 0xffffffff) >>> 0;
  };
  const record = (size, values) => {
    const b = new Uint8Array(size),
      v = new DataView(b.buffer);
    for (const [at, value, w] of values)
      if (w === 4) v.setUint32(at, value, true);
      else v.setUint16(at, value, true);
    return b;
  };
  for (const [name, source] of Object.entries(files)) {
    const n = bytes.encode(name),
      data =
        source instanceof Blob
          ? new Uint8Array(await source.arrayBuffer())
          : bytes.encode(source),
      sum = crc(data),
      length = data.length;
    const local = record(30, [
      [0, 0x04034b50, 4],
      [4, 20],
      [6, 0x800],
      [14, sum, 4],
      [18, length, 4],
      [22, length, 4],
      [26, n.length],
    ]);
    const info = record(46, [
      [0, 0x02014b50, 4],
      [4, 20],
      [6, 20],
      [8, 0x800],
      [16, sum, 4],
      [20, length, 4],
      [24, length, 4],
      [28, n.length],
      [42, offset, 4],
    ]);
    parts.push(local, n, data);
    central.push(info, n);
    offset += local.length + n.length + length;
    total += info.length + n.length;
  }
  const count = Object.keys(files).length;
  return new Blob(
    [
      ...parts,
      ...central,
      record(22, [
        [0, 0x06054b50, 4],
        [8, count],
        [10, count],
        [12, total, 4],
        [16, offset, 4],
      ]),
    ],
    { type: 'application/zip' },
  );
}
