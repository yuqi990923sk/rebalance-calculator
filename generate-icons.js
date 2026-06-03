// Node.js script to generate PNG icons for the PWA
// Creates 192x192 and 512x512 icons with gradient background and emoji

const zlib = require('zlib');
const fs = require('fs');
const path = require('path');

const ICONS_DIR = path.join(__dirname, 'icons');

function crc32(buf) {
  let crc = 0xffffffff;
  const table = new Int32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c;
  }
  for (let i = 0; i < buf.length; i++) {
    crc = table[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function createChunk(type, data) {
  const typeBytes = Buffer.from(type, 'ascii');
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length, 0);
  const combined = Buffer.concat([typeBytes, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([length, combined, crcBuf]);
}

function lerp(a, b, t) {
  return Math.round(a + (b - a) * t);
}

function generateIcon(size) {
  // Create IHDR data
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(size, 0);   // width
  ihdrData.writeUInt32BE(size, 4);   // height
  ihdrData.writeUInt8(8, 8);          // bit depth
  ihdrData.writeUInt8(2, 9);          // color type: RGB
  ihdrData.writeUInt8(0, 10);         // compression
  ihdrData.writeUInt8(0, 11);         // filter
  ihdrData.writeUInt8(0, 12);         // interlace

  // Generate pixel data with gradient
  // Three-stop gradient: teal (#14b8a6) -> blue (#3b82f6) -> purple (#8b5cf6)
  const stops = [
    { pos: 0.0, r: 0x14, g: 0xb8, b: 0xa6 },
    { pos: 0.5, r: 0x3b, g: 0x82, b: 0xf6 },
    { pos: 1.0, r: 0x8b, g: 0x5c, b: 0xf6 }
  ];

  // Rounded rectangle mask
  const cornerRadius = size * 0.22;
  function inRoundedRect(x, y) {
    // Check if point is inside rounded rectangle (all four conditions must be true)
    if (x >= cornerRadius && x < size - cornerRadius && y >= cornerRadius && y < size - cornerRadius) return true;

    // Check four corners
    let cx, cy;
    if (x < cornerRadius && y < cornerRadius) { cx = cornerRadius; cy = cornerRadius; }
    else if (x >= size - cornerRadius && y < cornerRadius) { cx = size - cornerRadius; cy = cornerRadius; }
    else if (x < cornerRadius && y >= size - cornerRadius) { cx = cornerRadius; cy = size - cornerRadius; }
    else if (x >= size - cornerRadius && y >= size - cornerRadius) { cx = size - cornerRadius; cy = size - cornerRadius; }
    else return true; // Edge regions - inside

    const dx = x - cx;
    const dy = y - cy;
    return (dx * dx + dy * dy) <= cornerRadius * cornerRadius;
  }

  const rawData = [];
  for (let y = 0; y < size; y++) {
    rawData.push(0); // filter byte: None
    for (let x = 0; x < size; x++) {
      if (!inRoundedRect(x, y)) {
        // Transparent-like (use background color for non-rounded areas)
        rawData.push(0x08, 0x0c, 0x17);
        continue;
      }

      // Calculate gradient position (diagonal)
      const t = (x + y) / (2 * size);

      // Find which two stops to interpolate between
      let r, g, b;
      if (t <= stops[0].pos) {
        r = stops[0].r; g = stops[0].g; b = stops[0].b;
      } else if (t >= stops[2].pos) {
        r = stops[2].r; g = stops[2].g; b = stops[2].b;
      } else if (t < stops[1].pos) {
        const f = (t - stops[0].pos) / (stops[1].pos - stops[0].pos);
        r = lerp(stops[0].r, stops[1].r, f);
        g = lerp(stops[0].g, stops[1].g, f);
        b = lerp(stops[0].b, stops[1].b, f);
      } else {
        const f = (t - stops[1].pos) / (stops[2].pos - stops[1].pos);
        r = lerp(stops[1].r, stops[2].r, f);
        g = lerp(stops[1].g, stops[2].g, f);
        b = lerp(stops[1].b, stops[2].b, f);
      }
      rawData.push(r, g, b);
    }
  }

  const rawBuffer = Buffer.from(rawData);
  const compressed = zlib.deflateSync(rawBuffer);

  // Build PNG
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrChunk = createChunk('IHDR', ihdrData);
  const idatChunk = createChunk('IDAT', compressed);
  const iendChunk = createChunk('IEND', Buffer.alloc(0));

  const png = Buffer.concat([signature, ihdrChunk, idatChunk, iendChunk]);

  const filename = path.join(ICONS_DIR, `icon-${size}.png`);
  fs.writeFileSync(filename, png);
  console.log(`Created: ${filename} (${png.length} bytes)`);
}

// Ensure icons directory exists
fs.mkdirSync(ICONS_DIR, { recursive: true });

// Generate both sizes
generateIcon(192);
generateIcon(512);
console.log('Done! Icons generated successfully.');
