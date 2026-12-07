'use strict';
// Save and share, the same on every page. Ported from the Global Waste Trade
// Data Hub so both sites share one standard.
//   SPOTShare.page = {title(k), link(k), file(k, fmt)}; file resolves to [filename, data].
//   [data-share="k"] opens the share menu; [data-ssave="k"][data-fmt] saves through page.file.
//   SPOTShare.bar(k) builds the standard bar under a chart: Save PNG SVG, Data CSV Excel, More options, then Share.
//   [data-smore="k"] opens the Save and download panel (savepanel.js): title, sizes, formats and data.
//   capture(el) draws a block of the page once; compose(cap, o) puts the title, subtitle, note and caption
//   round it at any size; render(svg, fmt) makes the PNG, JPEG or PDF.
//   [data-share-row] holds the "Share this page" row: Copy link, each network, More.
window.SPOTShare = (function () {
  const SITE = 'SPOT Explorer';
  const enc = encodeURIComponent;
  const NETS = [
    ['LinkedIn', u => `https://www.linkedin.com/sharing/share-offsite/?url=${enc(u)}`],
    ['X', (u, t) => `https://x.com/intent/post?text=${enc(t)}&url=${enc(u)}`],
    ['Bluesky', (u, t) => `https://bsky.app/intent/compose?text=${enc(t + ' ' + u)}`],
    ['Facebook', u => `https://www.facebook.com/sharer/sharer.php?u=${enc(u)}`],
    ['Threads', (u, t) => `https://www.threads.com/intent/post?text=${enc(t + ' ' + u)}`],
    ['Reddit', (u, t) => `https://www.reddit.com/submit?url=${enc(u)}&title=${enc(t)}`],
    ['WhatsApp', (u, t) => `https://wa.me/?text=${enc(t + ' ' + u)}`],
    ['Telegram', (u, t) => `https://t.me/share/url?url=${enc(u)}&text=${enc(t)}`],
    ['Mastodon', null],
    ['Email', (u, t) => `mailto:?subject=${enc(t)}&body=${enc(t + '\n\n' + u)}`],
  ];
  // Each network's own mark, from Simple Icons (CC0; LinkedIn from v9, before it was withdrawn there), in its brand colour.
  // X and Threads are black marks, so they take the page's ink colour.
  const ICONS = {
    LinkedIn: ['#0A66C2', 'M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 5.455v6.286zM5.337 7.433c-1.144 0-2.063-.926-2.063-2.065 0-1.138.92-2.063 2.063-2.063 1.14 0 2.064.925 2.064 2.063 0 1.139-.925 2.065-2.064 2.065zm1.782 13.019H3.555V9h3.564v11.452zM22.225 0H1.771C.792 0 0 .774 0 1.729v20.542C0 23.227.792 24 1.771 24h20.451C23.2 24 24 23.227 24 22.271V1.729C24 .774 23.2 0 22.222 0h.003z'],
    X: ['var(--ink,#000)', 'M14.234 10.162 22.977 0h-2.072l-7.591 8.824L7.251 0H.258l9.168 13.343L.258 24H2.33l8.016-9.318L16.749 24h6.993zm-2.837 3.299-.929-1.329L3.076 1.56h3.182l5.965 8.532.929 1.329 7.754 11.09h-3.182z'],
    Bluesky: ['#1185FE', 'M5.202 2.857C7.954 4.922 10.913 9.11 12 11.358c1.087-2.247 4.046-6.436 6.798-8.501C20.783 1.366 24 .213 24 3.883c0 .732-.42 6.156-.667 7.037-.856 3.061-3.978 3.842-6.755 3.37 4.854.826 6.089 3.562 3.422 6.299-5.065 5.196-7.28-1.304-7.847-2.97-.104-.305-.152-.448-.153-.327 0-.121-.05.022-.153.327-.568 1.666-2.782 8.166-7.847 2.97-2.667-2.737-1.432-5.473 3.422-6.3-2.777.473-5.899-.308-6.755-3.369C.42 10.04 0 4.615 0 3.883c0-3.67 3.217-2.517 5.202-1.026'],
    Facebook: ['#0866FF', 'M9.101 23.691v-7.98H6.627v-3.667h2.474v-1.58c0-4.085 1.848-5.978 5.858-5.978.401 0 .955.042 1.468.103a8.68 8.68 0 0 1 1.141.195v3.325a8.623 8.623 0 0 0-.653-.036 26.805 26.805 0 0 0-.733-.009c-.707 0-1.259.096-1.675.309a1.686 1.686 0 0 0-.679.622c-.258.42-.374.995-.374 1.752v1.297h3.919l-.386 2.103-.287 1.564h-3.246v8.245C19.396 23.238 24 18.179 24 12.044c0-6.627-5.373-12-12-12s-12 5.373-12 12c0 5.628 3.874 10.35 9.101 11.647Z'],
    Threads: ['var(--ink,#000)', 'M18.263 11.097c-.03-3.486-1.92-5.586-5.111-5.586-2.13 0-3.922.963-4.863 2.499l2.062 1.438c.535-.843 1.272-1.543 2.628-1.543 1.528 0 2.318.85 2.544 2.431a15 15 0 0 0-2.236-.173c-4.125 0-6.068 1.867-6.068 4.336s1.943 3.99 4.804 3.99c3.139 0 5.013-2.115 5.781-4.735.798.361 1.348 1.204 1.348 2.47 0 3.387-3.907 5.232-7.22 5.232-4.885 0-8.077-3.207-8.077-8.424 0-6.392 4.223-10.487 9.9-10.487 3.808 0 5.69 1.671 6.97 3.914l2.108-1.475C21.44 2.078 18.331 0 13.663 0 6.227 0 1.168 5.277 1.168 12.934c0 7 4.953 11.066 10.856 11.066 4.878 0 9.809-2.846 9.809-7.716 0-2.545-1.46-4.231-3.569-5.187m-6.33 4.855c-1.077 0-2.026-.512-2.026-1.453 0-1.483 1.822-1.934 3.606-1.934.678 0 1.34.045 1.927.173-.422 1.927-1.671 3.215-3.508 3.214Z'],
    Reddit: ['#FF4500', 'M12 0C5.373 0 0 5.373 0 12c0 3.314 1.343 6.314 3.515 8.485l-2.286 2.286C.775 23.225 1.097 24 1.738 24H12c6.627 0 12-5.373 12-12S18.627 0 12 0Zm4.388 3.199c1.104 0 1.999.895 1.999 1.999 0 1.105-.895 2-1.999 2-.946 0-1.739-.657-1.947-1.539v.002c-1.147.162-2.032 1.15-2.032 2.341v.007c1.776.067 3.4.567 4.686 1.363.473-.363 1.064-.58 1.707-.58 1.547 0 2.802 1.254 2.802 2.802 0 1.117-.655 2.081-1.601 2.531-.088 3.256-3.637 5.876-7.997 5.876-4.361 0-7.905-2.617-7.998-5.87-.954-.447-1.614-1.415-1.614-2.538 0-1.548 1.255-2.802 2.803-2.802.645 0 1.239.218 1.712.585 1.275-.79 2.881-1.291 4.64-1.365v-.01c0-1.663 1.263-3.034 2.88-3.207.188-.911.993-1.595 1.959-1.595Zm-8.085 8.376c-.784 0-1.459.78-1.506 1.797-.047 1.016.64 1.429 1.426 1.429.786 0 1.371-.369 1.418-1.385.047-1.017-.553-1.841-1.338-1.841Zm7.406 0c-.786 0-1.385.824-1.338 1.841.047 1.017.634 1.385 1.418 1.385.785 0 1.473-.413 1.426-1.429-.046-1.017-.721-1.797-1.506-1.797Zm-3.703 4.013c-.974 0-1.907.048-2.77.135-.147.015-.241.168-.183.305.483 1.154 1.622 1.964 2.953 1.964 1.33 0 2.47-.81 2.953-1.964.057-.137-.037-.29-.184-.305-.863-.087-1.795-.135-2.769-.135Z'],
    WhatsApp: ['#25D366', 'M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z'],
    Telegram: ['#26A5E4', 'M11.944 0A12 12 0 0 0 0 12a12 12 0 0 0 12 12 12 12 0 0 0 12-12A12 12 0 0 0 12 0a12 12 0 0 0-.056 0zm4.962 7.224c.1-.002.321.023.465.14a.506.506 0 0 1 .171.325c.016.093.036.306.02.472-.18 1.898-.962 6.502-1.36 8.627-.168.9-.499 1.201-.82 1.23-.696.065-1.225-.46-1.9-.902-1.056-.693-1.653-1.124-2.678-1.8-1.185-.78-.417-1.21.258-1.91.177-.184 3.247-2.977 3.307-3.23.007-.032.014-.15-.056-.212s-.174-.041-.249-.024c-.106.024-1.793 1.14-5.061 3.345-.48.33-.913.49-1.302.48-.428-.008-1.252-.241-1.865-.44-.752-.245-1.349-.374-1.297-.789.027-.216.325-.437.893-.663 3.498-1.524 5.83-2.529 6.998-3.014 3.332-1.386 4.025-1.627 4.476-1.635z'],
    Mastodon: ['#6364FF', 'M23.268 5.313c-.35-2.578-2.617-4.61-5.304-5.004C17.51.242 15.792 0 11.813 0h-.03c-3.98 0-4.835.242-5.288.309C3.882.692 1.496 2.518.917 5.127.64 6.412.61 7.837.661 9.143c.074 1.874.088 3.745.26 5.611.118 1.24.325 2.47.62 3.68.55 2.237 2.777 4.098 4.96 4.857 2.336.792 4.849.923 7.256.38.265-.061.527-.132.786-.213.585-.184 1.27-.39 1.774-.753a.057.057 0 0 0 .023-.043v-1.809a.052.052 0 0 0-.02-.041.053.053 0 0 0-.046-.01 20.282 20.282 0 0 1-4.709.545c-2.73 0-3.463-1.284-3.674-1.818a5.593 5.593 0 0 1-.319-1.433.053.053 0 0 1 .066-.054c1.517.363 3.072.546 4.632.546.376 0 .75 0 1.125-.01 1.57-.044 3.224-.124 4.768-.422.038-.008.077-.015.11-.024 2.435-.464 4.753-1.92 4.989-5.604.008-.145.03-1.52.03-1.67.002-.512.167-3.63-.024-5.545zm-3.748 9.195h-2.561V8.29c0-1.309-.55-1.976-1.67-1.976-1.23 0-1.846.79-1.846 2.35v3.403h-2.546V8.663c0-1.56-.617-2.35-1.848-2.35-1.112 0-1.668.668-1.67 1.977v6.218H4.822V8.102c0-1.31.337-2.35 1.011-3.12.696-.77 1.608-1.164 2.74-1.164 1.311 0 2.302.5 2.962 1.498l.638 1.06.638-1.06c.66-.999 1.65-1.498 2.96-1.498 1.13 0 2.043.395 2.74 1.164.675.77 1.012 1.81 1.012 3.12z'],
    Email: ['var(--muted,#46566a)', 'M2 5.5A1.5 1.5 0 0 1 3.5 4h17A1.5 1.5 0 0 1 22 5.5v13a1.5 1.5 0 0 1-1.5 1.5h-17A1.5 1.5 0 0 1 2 18.5v-13Zm2 .9V18h16V6.4l-7.4 5.9a1 1 0 0 1-1.2 0L4 6.4ZM5.9 6l6.1 4.8L18.1 6H5.9Z'],
  };
  const LINK_ICON = '<svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13.5a4.5 4.5 0 0 0 6.4.4l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.7 1.7"/><path d="M14 10.5a4.5 4.5 0 0 0-6.4-.4l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.7-1.7"/></svg>';
  const SHARE_ICON = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="3.5" r="2"/><circle cx="4" cy="8" r="2"/><circle cx="12" cy="12.5" r="2"/><path d="M5.8 7l4.4-2.5M5.8 9l4.4 2.5"/></svg>';
  const netIcon = n => { const i = ICONS[n]; return i ? `<svg class="ss-ic" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" style="fill:${i[0]}"><path d="${i[1]}"/></svg>` : ''; };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]));
  const store = {get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch {} }};
  const api = {page: null};

  // ---------- files ----------
  const TYPES = {json: 'application/json', csv: 'text/csv', svg: 'image/svg+xml', png: 'image/png', jpg: 'image/jpeg', pdf: 'application/pdf', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
  function download(name, data) {
    const ext = name.split('.').pop(), blob = data instanceof Blob ? data : new Blob([data], {type: (TYPES[ext] || 'application/octet-stream') + ';charset=utf-8'});
    const url = URL.createObjectURL(blob), a = document.createElement('a');
    a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 4000); note(`Saved ${name}`);
  }
  // The biggest picture a phone's browser will draw (iOS Safari stops at 16.7 million pixels).
  const MAX_SIDE = 8192, MAX_AREA = 16777216;
  const fitPixels = (w, h) => { const k = Math.min(1, MAX_SIDE / w, MAX_SIDE / h, Math.sqrt(MAX_AREA / (w * h))); return [Math.max(1, Math.floor(w * k)), Math.max(1, Math.floor(h * k))]; };
  // An SVG drawn onto a canvas of its own pixel size (its width and height), or scale times it.
  function svgCanvas(str, scale = 1, bg = null) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => {
        const [w, h] = fitPixels(img.width * scale, img.height * scale), c = document.createElement('canvas'); c.width = w; c.height = h;
        const x = c.getContext('2d'); if (bg) { x.fillStyle = bg; x.fillRect(0, 0, w, h); }
        x.drawImage(img, 0, 0, w, h); resolve(c);
      };
      img.onerror = () => reject(Error('picture')); img.src = 'data:image/svg+xml;charset=utf-8,' + enc(str);
    });
  }
  const toBlob = (c, type, q) => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(Error(type)), type, q));
  function svgToPNG(str, scale = 2) { return svgCanvas(str, scale).then(c => toBlob(c, 'image/png')); }
  // Dots per inch written into a PNG (a pHYs chunk) or JPEG (its JFIF header), so a word processor places a print-size
  // picture at its size on the page.
  async function withDPI(blob, dpi) {
    if (!dpi || dpi === 96) return blob;
    const b = new Uint8Array(await blob.arrayBuffer());
    if (b[0] === 0x89 && b[1] === 0x50) {
      const ppm = Math.round(dpi / 0.0254), chunk = new Uint8Array(21), v = new DataView(chunk.buffer);
      v.setUint32(0, 9); chunk.set([0x70, 0x48, 0x59, 0x73], 4); v.setUint32(8, ppm); v.setUint32(12, ppm); chunk[16] = 1;
      v.setUint32(17, crc32(chunk.subarray(4, 17)));
      const at = 33; // after the signature (8) and IHDR (25)
      return new Blob([b.subarray(0, at), chunk, b.subarray(at)], {type: 'image/png'});
    }
    if (b[0] === 0xFF && b[1] === 0xD8 && b[6] === 0x4A && b[7] === 0x46 && b[8] === 0x49 && b[9] === 0x46) {
      b[13] = 1; b[14] = dpi >> 8; b[15] = dpi & 255; b[16] = dpi >> 8; b[17] = dpi & 255;
      return new Blob([b], {type: 'image/jpeg'});
    }
    return blob;
  }
  const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(b) { let c = 0xFFFFFFFF; for (let i = 0; i < b.length; i++) c = CRC[(c ^ b[i]) & 255] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }

  // A one-page PDF holding the picture at full resolution: lossless (Flate) where the browser can compress, else a
  // high-quality JPEG. The page is the picture's size at its dots per inch.
  async function pdf(canvas, o = {}) {
    const te = new TextEncoder(), w = canvas.width, h = canvas.height, dpi = o.dpi || 96;
    const pw = +(w * 72 / dpi).toFixed(2), ph = +(h * 72 / dpi).toFixed(2);
    let data, filter;
    if (window.CompressionStream) {
      const px = canvas.getContext('2d').getImageData(0, 0, w, h).data, rgb = new Uint8Array(w * h * 3);
      for (let i = 0, j = 0; i < px.length; i += 4, j += 3) { const a = px[i + 3] / 255; rgb[j] = px[i] * a + 255 * (1 - a); rgb[j + 1] = px[i + 1] * a + 255 * (1 - a); rgb[j + 2] = px[i + 2] * a + 255 * (1 - a); }
      data = new Uint8Array(await new Response(new Blob([rgb]).stream().pipeThrough(new CompressionStream('deflate'))).arrayBuffer()); filter = 'FlateDecode';
    } else {
      const flat = document.createElement('canvas'); flat.width = w; flat.height = h; const x = flat.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(canvas, 0, 0);
      data = new Uint8Array(await (await toBlob(flat, 'image/jpeg', .95)).arrayBuffer()); filter = 'DCTDecode';
    }
    // Text in the document information as UTF-16, so names such as Côte d'Ivoire survive.
    const str = t => '<FEFF' + [...String(t || '')].map(ch => { const c = ch.codePointAt(0); if (c < 0x10000) return c.toString(16).padStart(4, '0'); const v = c - 0x10000; return ((v >> 10) + 0xD800).toString(16) + ((v & 1023) + 0xDC00).toString(16); }).join('').toUpperCase() + '>';
    const draw = `q ${pw} 0 0 ${ph} 0 0 cm /Im0 Do Q`;
    const objs = [
      '<< /Type /Catalog /Pages 2 0 R >>',
      '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${pw} ${ph}] /Resources << /XObject << /Im0 4 0 R >> >> /Contents 5 0 R >>`,
      [`<< /Type /XObject /Subtype /Image /Width ${w} /Height ${h} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /${filter} /Length ${data.length} >>\nstream\n`, data, '\nendstream'],
      `<< /Length ${draw.length} >>\nstream\n${draw}\nendstream`,
      `<< /Title ${str(o.title)} /Subject ${str(o.subject)} /Creator (${SITE}) /Producer (${SITE}) >>`,
    ];
    const parts = [te.encode('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n')], at = []; let off = parts[0].length;
    objs.forEach((ob, i) => {
      at.push(off);
      for (const piece of [`${i + 1} 0 obj\n`, ...(Array.isArray(ob) ? ob : [ob]), '\nendobj\n']) { const b = typeof piece === 'string' ? te.encode(piece) : piece; parts.push(b); off += b.length; }
    });
    const xref = `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + at.map(n => String(n).padStart(10, '0') + ' 00000 n \n').join('') +
      `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R /Info ${objs.length} 0 R >>\nstartxref\n${off}\n%%EOF\n`;
    parts.push(te.encode(xref));
    return new Blob(parts, {type: 'application/pdf'});
  }
  // A composed picture (compose) as a file: fmt png, jpg, svg or pdf.
  async function render(pic, fmt, o = {}) {
    if (fmt === 'svg') return new Blob([pic.svg], {type: 'image/svg+xml;charset=utf-8'});
    const c = await svgCanvas(pic.svg, 1, fmt === 'png' ? null : '#ffffff');
    if (fmt === 'pdf') return pdf(c, {dpi: o.dpi, title: o.title, subject: o.subject});
    return withDPI(await toBlob(c, fmt === 'jpg' ? 'image/jpeg' : 'image/png', .95), o.dpi);
  }
  const cell = v => { const t = v == null ? '' : String(v); return /[",\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  // A UTF-8 byte-order mark keeps Excel from garbling names such as Côte d'Ivoire.
  const csv = (keys, rows, foot) => '﻿' + [keys.map(cell).join(','), ...rows.map(r => keys.map(k => cell(r[k])).join(',')), ...(foot && foot.length ? ['', ...foot.map(cell)] : [])].join('\n');
  const slug = t => String(t).toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').slice(0, 70).replace(/^-|-$/g, '');
  function wrap(t, n) { const out = []; let line = ''; for (const w of String(t || '').split(' ')) { if (line && (line + ' ' + w).length > n) { out.push(line); line = w; } else line = line ? line + ' ' + w : w; } if (line) out.push(line); return out; }

  // Poppins, embedded in saved pictures so a PNG keeps the site's type.
  const FONT_FILES = [[400, 'Poppins-Regular'], [600, 'Poppins-SemiBold'], [700, 'Poppins-Bold']];
  let fontCSS = null;
  function fonts() {
    if (!fontCSS) fontCSS = Promise.all(FONT_FILES.map(([w, f]) => fetch('/static/vendor/fonts/' + f + '.woff2').then(r => r.ok ? r.blob() : null).then(b => b && new Promise(res => { const fr = new FileReader(); fr.onload = () => res(`@font-face{font-family:Poppins;font-weight:${w};src:url(${fr.result}) format("woff2")}`); fr.onerror = () => res(''); fr.readAsDataURL(b); })).catch(() => '')))
      .then(list => list.filter(Boolean).join(''));
    return fontCSS;
  }

  // ---------- any block of the page as one SVG ----------
  // Boxes, borders, text, inner SVGs, canvases and same-site images are redrawn from their on-screen layout,
  // so the picture matches the page (capture). Then the title on top, and the caption (what it shows, source,
  // licence) below, at the page's size or fitted to another (compose).
  //   o.skip: what to leave out; o.collapse: what to take out of the layout first; o.fit: trim empty space below;
  //   o.crop(): the part of el to draw, as a rectangle on the page; o.raster(node, ratio): a canvas's picture, for one
  //   that cannot be read back by itself (the globe's WebGL canvas, drawn again just then), drawn at o.ratio pixels a page pixel
  //   where the page can (the picture's Resolution, savepanel.js); o.arrange(): see below. cap.sharp: the page drew a picture
  //   that way, at cap.ratio, so a sharper picture needs it captured again.
  //   o.holes: parts left as holes, for a clip (clip.js) that draws them again for each frame: each is marked in the body (HOLE)
  //   and listed in cap.holes as {node, x, y, w, h} in the block's own units; compose then gives the picture in two layers.
  const HOLE = '<!--spot-hole-->';
  async function capture(el, o = {}) {
    const skip = o.skip || 'button,input,select,.spot-bar,.save';
    // controls named in o.collapse are taken out of the layout while the picture is made, so no gaps are left
    const hid = o.collapse ? [...el.querySelectorAll(o.collapse)] : [], was = hid.map(e => e.style.display);
    hid.forEach(e => { e.style.display = 'none'; });
    // o.arrange() moves things for the picture and returns how to put them back; all in one step, so the page never shows it
    let cap, undo = null;
    try { undo = o.arrange?.() || null; cap = draw(); } finally { try { undo?.(); } catch (e) { /* put back as far as it goes */ } hid.forEach((e, i) => { e.style.display = was[i]; }); }
    cap.fonts = await fonts();
    return cap;

    function draw() {
      let low = 0, sharp = false; // the lowest painted point, so o.fit can trim empty space under the chart
      const holes = [];
      const R = o.crop?.() || el.getBoundingClientRect(), W = Math.ceil(R.width), out = [], pics = out, txt = out, X = v => (v - R.left).toFixed(1), Y = v => (v - R.top).toFixed(1);
      const col = c => { if (!c) return 'none'; const m = /^color\(srgb ([\d.e-]+) ([\d.e-]+) ([\d.e-]+)(?: \/ ([\d.]+))?\)$/.exec(c); if (m) return `rgba(${Math.round(m[1] * 255)},${Math.round(m[2] * 255)},${Math.round(m[3] * 255)},${m[4] ?? 1})`; return c; };
      const clear = c => !c || c === 'transparent' || /rgba\(.*,\s*0\)$/.test(c);
      // CSS gradients (the map legend's colour ramp, the hatched "unavailable" swatch) become SVG paints
      const defs = [];
      const split = s => { const out = []; let depth = 0, cur = ''; for (const ch of s) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && !depth) { out.push(cur.trim()); cur = ''; } else cur += ch; } if (cur.trim()) out.push(cur.trim()); return out; };
      const paint = (img, r) => {
        const m = /^(repeating-)?linear-gradient\((.*)\)$/.exec(img.trim()); if (!m) return null;
        const parts = split(m[2]); let angle = 180;
        if (/^(to |-?[\d.]+deg)/.test(parts[0])) { const d = parts.shift(); angle = /deg$/.test(d) ? parseFloat(d) : ({'to right': 90, 'to left': 270, 'to top': 0, 'to bottom': 180})[d] ?? 180; }
        const stops = parts.map(s => { const c = /^(rgba?\([^)]*\)|#[0-9a-f]+|[a-z]+)\s*(.*)$/i.exec(s); return c ? {c: col(c[1]), at: c[2].split(/\s+/).filter(Boolean)} : null; }).filter(Boolean);
        if (!stops.length) return null;
        const id = 'g' + defs.length;
        if (m[1]) { // a hatch: stripes of the first colour on the last, at the gradient's angle
          const size = parseFloat(stops[stops.length - 1].at.pop()) || 4, line = parseFloat(stops[0].at.pop()) || 1;
          defs.push(`<pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse" patternTransform="rotate(${angle - 90})"><rect width="${size}" height="${size}" fill="${stops[stops.length - 1].c}"/><rect width="${line}" height="${size}" fill="${stops[0].c}"/></pattern>`);
          return `url(#${id})`;
        }
        const rad = (angle - 90) * Math.PI / 180, dx = Math.cos(rad) / 2, dy = Math.sin(rad) / 2;
        const list = []; stops.forEach((s, i) => { const at = s.at.length ? s.at : [String(stops.length > 1 ? i / (stops.length - 1) * 100 : 0) + '%']; at.forEach(a => list.push(`<stop offset="${a.endsWith('px') ? parseFloat(a) / (Math.abs(dx) > Math.abs(dy) ? r.width : r.height) : parseFloat(a) / 100}" stop-color="${s.c}"/>`)); });
        defs.push(`<linearGradient id="${id}" x1="${.5 - dx}" y1="${.5 - dy}" x2="${.5 + dx}" y2="${.5 + dy}">${list.join('')}</linearGradient>`);
        return `url(#${id})`;
      };
      const fam = f => esc(f.replace(/"/g, "'"));
      const props = ['fill', 'stroke', 'stroke-width', 'stroke-opacity', 'fill-opacity', 'opacity', 'font-size', 'font-weight', 'font-family', 'stroke-dasharray', 'text-anchor', 'dominant-baseline', 'paint-order', 'stroke-linejoin', 'stroke-linecap', 'display', 'visibility', 'mix-blend-mode', 'vector-effect'];
      const raster = (node, r) => {
        let href = null;
        try {
          href = o.raster?.(node, o.ratio) || null;
          if (href) sharp = true; // drawn by the page, at o.ratio
          else if (node.tagName.toLowerCase() === 'canvas') href = node.toDataURL('image/png');
          else if (node.complete && node.naturalWidth) {
            const u = new URL(node.currentSrc || node.src, location.href);
            if (u.protocol === 'data:') href = u.href;
            else if (u.origin === location.origin) { const c = document.createElement('canvas'); c.width = node.naturalWidth; c.height = node.naturalHeight; c.getContext('2d').drawImage(node, 0, 0); href = c.toDataURL('image/png'); }
          }
        } catch { href = null; } // another site's picture (the street base map) cannot be read back, so it is left out
        if (href) low = Math.max(low, r.bottom);
        if (href) pics.push(`<image x="${X(r.left)}" y="${Y(r.top)}" width="${r.width.toFixed(1)}" height="${r.height.toFixed(1)}" preserveAspectRatio="none" href="${href}"/>`);
      };
      const walk = (node, clipR) => {
        if (node.nodeType === 3) {
          const t = node.textContent; if (!t.trim()) return;
          const pe = node.parentElement, cs = getComputedStyle(pe); if (cs.visibility === 'hidden' || +cs.opacity === 0) return;
          const up = cs.textTransform === 'uppercase', fs = parseFloat(cs.fontSize), ls = parseFloat(cs.letterSpacing) || 0, rg = document.createRange(), re = /[^\s-]+-?|-/g;
          let m, run = null, cut = false;
          const emit = r => txt.push(`<text x="${X(r.x)}" y="${Y(r.top + r.h * .79)}" textLength="${(r.r - r.x).toFixed(1)}" lengthAdjust="spacingAndGlyphs" font-family="${fam(cs.fontFamily)}" font-size="${fs}" font-weight="${cs.fontWeight}"${cs.fontStyle === 'italic' ? ' font-style="italic"' : ''}${ls ? ` letter-spacing="${ls}"` : ''} fill="${col(cs.color)}">${esc(up ? r.t.toUpperCase() : r.t)}</text>`);
          while (!cut && (m = re.exec(t))) {
            rg.setStart(node, m.index); rg.setEnd(node, m.index + m[0].length);
            const r = rg.getClientRects()[0]; if (!r || !r.width) continue;
            if (clipR != null && r.right > clipR + 1) { if (run) { run.t += '…'; run.r = Math.min(clipR, run.r + fs * .6); } else run = {t: '…', x: r.left, r: r.left + fs * .6, top: r.top, h: r.height}; cut = true; break; }
            if (run && Math.abs(r.top - run.top) < 2) { run.t += (run.t.endsWith('-') || r.left - run.r < 1 ? '' : ' ') + m[0]; run.r = r.right; }
            else { if (run) emit(run); run = {t: m[0], x: r.left, r: r.right, top: r.top, h: r.height}; }
          }
          if (run) { emit(run); low = Math.max(low, run.top + run.h); } return;
        }
        if (node.nodeType !== 1) return;
        const cs = getComputedStyle(node); if (cs.display === 'none' || cs.visibility === 'hidden' || node.hidden || node.matches(skip)) return;
        const r = node.getBoundingClientRect(); if (!r.width && !r.height) return;
        const tag = node.tagName.toLowerCase();
        if (o.holes && node.matches(o.holes)) { holes.push({node, x: r.left - R.left, y: r.top - R.top, w: r.width, h: r.height}); out.push(HOLE); low = Math.max(low, r.bottom); return; }
        if (tag === 'canvas' || tag === 'img') { raster(node, r); return; }
        if (tag === 'svg') {
          if (!clear(cs.backgroundColor)) out.push(`<rect x="${X(r.left)}" y="${Y(r.top)}" width="${r.width.toFixed(1)}" height="${r.height.toFixed(1)}" rx="${Math.min(parseFloat(cs.borderTopLeftRadius) || 0, r.width / 2, r.height / 2)}" fill="${col(cs.backgroundColor)}"/>`);
          // the viewBox fills the content box, inside any padding
          const inset = k => (parseFloat(cs['padding' + k]) || 0) + (parseFloat(cs['border' + k + 'Width']) || 0);
          const box = {left: r.left + inset('Left'), top: r.top + inset('Top'), width: r.width - inset('Left') - inset('Right'), height: r.height - inset('Top') - inset('Bottom')};
          const cl = node.cloneNode(true), src = node.querySelectorAll('*'), c = cl.querySelectorAll('*');
          src.forEach((e, i) => { const s2 = getComputedStyle(e); for (const p of props) { const v = s2.getPropertyValue(p); if (v && !(p === 'display' && v !== 'none') && !(p === 'visibility' && v !== 'hidden') && !(p === 'mix-blend-mode' && v === 'normal') && !(p === 'vector-effect' && v === 'none')) c[i].setAttribute(p, p === 'fill' || p === 'stroke' ? col(v) : p === 'font-family' ? v.replace(/"/g, "'") : v); } c[i].removeAttribute('class'); c[i].removeAttribute('style'); });
          // the svg's own fill and stroke settings pass down to its children
          for (const p of ['fill', 'stroke', 'stroke-width', 'stroke-linecap', 'stroke-linejoin']) { const v = cs.getPropertyValue(p); if (v) cl.setAttribute(p, p === 'fill' || p === 'stroke' ? col(v) : v); }
          cl.setAttribute('x', X(box.left)); cl.setAttribute('y', Y(box.top)); cl.setAttribute('width', box.width); cl.setAttribute('height', box.height);
          if (!cl.getAttribute('viewBox')) cl.setAttribute('viewBox', `0 0 ${box.width} ${box.height}`);
          low = Math.max(low, r.bottom);
          ['class', 'style', 'id', 'role', 'aria-label', 'tabindex'].forEach(a => cl.removeAttribute(a));
          cl.setAttribute('overflow', cs.overflow === 'visible' ? 'visible' : 'hidden');
          pics.push(new XMLSerializer().serializeToString(cl).replace(/ xmlns="[^"]*"/, '')); return;
        }
        const grad = cs.backgroundImage && cs.backgroundImage !== 'none' ? paint(cs.backgroundImage, r) : null;
        const bg = grad || cs.backgroundColor, rad = parseFloat(cs.borderTopLeftRadius) || 0, bw = parseFloat(cs.borderTopWidth) || 0, bc = cs.borderTopColor, bs = cs.borderTopStyle;
        const sameB = ['Right', 'Bottom', 'Left'].every(k => parseFloat(cs['border' + k + 'Width']) === bw && cs['border' + k + 'Style'] === bs);
        const rx = Math.min(rad, r.height / 2, r.width / 2);
        if (!clear(bg) || (sameB && bw && bs !== 'none')) {
          if (node !== el) low = Math.max(low, r.bottom);
          const h = sameB && bw && bs !== 'none' ? bw / 2 : 0;
          out.push(`<rect x="${X(r.left + h)}" y="${Y(r.top + h)}" width="${Math.max(0, r.width - 2 * h).toFixed(1)}" height="${Math.max(0, r.height - 2 * h).toFixed(1)}" rx="${rx}" fill="${clear(bg) ? 'none' : col(bg)}"${cs.opacity !== '1' ? ` opacity="${cs.opacity}"` : ''}${h ? ` stroke="${col(bc)}" stroke-width="${bw}"${bs === 'dashed' ? ' stroke-dasharray="4 3"' : ''}` : ''}/>`);
        }
        if (!sameB) for (const [k, x1, y1, x2, y2] of [['Top', r.left, r.top, r.right, r.top], ['Bottom', r.left, r.bottom, r.right, r.bottom], ['Left', r.left, r.top, r.left, r.bottom], ['Right', r.right, r.top, r.right, r.bottom]]) {
          const w = parseFloat(cs['border' + k + 'Width']); if (!w || cs['border' + k + 'Style'] === 'none') continue;
          const o2 = k === 'Left' ? w / 2 : k === 'Right' ? -w / 2 : 0, v2 = k === 'Top' ? w / 2 : k === 'Bottom' ? -w / 2 : 0;
          out.push(`<line x1="${X(x1 + o2)}" y1="${Y(y1 + v2)}" x2="${X(x2 + o2)}" y2="${Y(y2 + v2)}" stroke="${col(cs['border' + k + 'Color'])}" stroke-width="${w}"/>`);
        }
        // a solid ::before or ::after stripe, such as the coloured edge of a profile card, clipped to the box's corners
        for (const which of ['::before', '::after']) {
          const ps = getComputedStyle(node, which);
          if (!ps || ps.content === 'none' || ps.content === 'normal' || ps.position !== 'absolute' || clear(ps.backgroundColor)) continue;
          const x = r.left + (parseFloat(cs.borderLeftWidth) || 0) + parseFloat(ps.left), y = r.top + (parseFloat(cs.borderTopWidth) || 0) + parseFloat(ps.top), w = parseFloat(ps.width), h = parseFloat(ps.height);
          if (![x, y, w, h].every(Number.isFinite) || !w || !h) continue;
          let cp = '';
          if (cs.overflow === 'hidden' && rx) { const id = 'c' + defs.length; defs.push(`<clipPath id="${id}"><rect x="${X(r.left)}" y="${Y(r.top)}" width="${r.width.toFixed(1)}" height="${r.height.toFixed(1)}" rx="${rx}"/></clipPath>`); cp = ` clip-path="url(#${id})"`; }
          out.push(`<rect x="${X(x)}" y="${Y(y)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" fill="${col(ps.backgroundColor)}"${cp}/>`);
        }
        const clip = cs.overflow === 'hidden' || cs.textOverflow === 'ellipsis' ? r.right - (parseFloat(cs.paddingRight) || 0) : clipR;
        for (const ch of node.childNodes) walk(ch, clip);
      };
      walk(el, null);
      // Everything is painted in page order, so an overlay such as the map legend sits on top of the map.
      const cs = getComputedStyle(el);
      const muted = col(cs.getPropertyValue(o.mutedVar || '--muted').trim() || '#46566a'), ink = col(cs.getPropertyValue('--ink').trim() || '#16273a');
      const H = Math.ceil(o.fit && low ? Math.min(R.height, low - R.top + 14) : R.height);
      const defsSVG = defs.length ? `<defs>${defs.join('')}</defs>` : '';
      return {W, H, body: defsSVG + out.join(''), defs: defsSVG, holes, ink, muted, sharp, ratio: o.ratio || null};
    }
  }

  // The captured block with the title (and an optional subtitle) on top and the caption below: o.note (your own
  // words) then o.caption (what it shows, source, licence). A margin goes all round, so the block lines up with them.
  //   o.size: {w, h} in pixels (h left out keeps the natural shape): the text keeps its size against the block and the
  //   block is fitted, centred, into the space between; without it the picture is the page's size times o.scale.
  //   o.bg: a colour, 'none' (transparent) or {fill, defs} (a gradient); o.dark: light text for a dark background.
  // Returns {svg, w, h, px}: w and h in pixels, px the picture's pixels for one of the block's (the page's) pixels.
  function compose(cap, o = {}) {
    const W = cap.W, H = cap.H, P = o.pad ?? 16, DW = W + 2 * P, FONT = 'Poppins, Segoe UI, Arial, sans-serif';
    const ink = o.dark ? '#ffffff' : cap.ink, muted = o.dark ? '#c3cfdd' : cap.muted;
    // o.text: the title and caption's size against the chart (bigger for print, where a wide map is shrunk to the page)
    const t = o.text || 1, f = v => +(v * t).toFixed(2);
    const tl = o.title ? wrap(o.title, Math.max(30, Math.floor(W / 11 / t))) : [];
    const sl = o.subtitle ? wrap(o.subtitle, Math.max(40, Math.floor(W / 7.4 / t))) : [];
    let top = P;
    const head = [];
    if (tl.length) { tl.forEach((l, i) => head.push(`<text x="${P}" y="${f(32 + i * 27)}" font-family="${FONT}" font-size="${f(21)}" font-weight="700" fill="${ink}">${esc(l)}</text>`)); top = f(18 + tl.length * 27); }
    if (sl.length) { const y0 = tl.length ? top + f(12) : f(30); sl.forEach((l, i) => head.push(`<text x="${P}" y="${f(y0 / t + i * 19)}" font-family="${FONT}" font-size="${f(14)}" fill="${muted}">${esc(l)}</text>`)); top = y0 + f((sl.length - 1) * 19 + 12); }
    const nl = o.note ? String(o.note).split(/\n+/).flatMap(x => wrap(x.trim(), Math.max(50, Math.floor(W / 7 / t)))) : [];
    const cl = wrap(o.caption || '', Math.max(60, Math.floor(W / 6.2 / t)));
    const bot = nl.length || cl.length ? f(16 + nl.length * 17 + cl.length * 15) : P;
    const NH = top + H + bot;
    // the frame, in the picture's own units (as on screen), and the pixels per unit
    let k = o.scale || 1, DH = NH, bw = W, bh = H, bx = P, by = top;
    if (o.size?.w) {
      k = o.size.w / DW;
      if (o.size.h) {
        DH = o.size.h / k;
        const room = Math.max(10, DH - top - bot), f = Math.min(1, room / H);
        bw = W * f; bh = H * f; bx = P + (W - bw) / 2; by = top + (room - bh) / 2;
      }
    }
    const cy = DH - bot + f(14);
    const foot = nl.map((l, i) => `<text x="${P}" y="${(cy + f(i * 17)).toFixed(1)}" font-family="${FONT}" font-size="${f(12.5)}" fill="${ink}">${esc(l)}</text>`)
      .concat(cl.map((l, i) => `<text x="${P}" y="${(cy + f(nl.length * 17 + i * 15)).toFixed(1)}" font-family="${FONT}" font-size="${f(11)}" fill="${muted}">${esc(l)}</text>`));
    const bg = o.bg || '#ffffff', paint = typeof bg === 'object' ? bg : {fill: bg};
    const w = Math.round(DW * k), h = Math.round(DH * k), dw = +DW.toFixed(2), dh = +DH.toFixed(2);
    const open = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${dw} ${dh}">${cap.fonts ? `<defs><style>${cap.fonts}</style></defs>` : ''}`;
    const block = body => `<svg x="${bx.toFixed(2)}" y="${by.toFixed(2)}" width="${bw.toFixed(2)}" height="${bh.toFixed(2)}" viewBox="0 0 ${W} ${H}" overflow="hidden">${body}</svg>`;
    const back = (paint.defs || '') + (paint.fill === 'none' ? '' : `<rect width="${dw}" height="${dh}" fill="${paint.fill}"/>`);
    const svg = open + back + head.join('') + block(cap.body.split(HOLE).join('')) + foot.join('') + '</svg>';
    const px = bw / W * w / dw;
    if (!cap.body.includes(HOLE)) return {svg, w, h, px};
    // A clip's still parts in layers between its holes (clip.js): the first with the background, title and caption, then one
    // after each hole (null where nothing is drawn there); and where the holes go: px = x0 + kx * x
    const defs = cap.defs || '', bits = cap.body.slice(cap.body.startsWith(defs) ? defs.length : 0).split(HOLE);
    const sx = w / dw, sy = h / dh;
    const parts = bits.map((b, i) => i === 0 ? open + back + head.join('') + block(defs + b) + foot.join('') + '</svg>' : b.trim() ? open + block(defs + b) + '</svg>' : null);
    return {svg, w, h, px, layers: {parts, x0: bx * sx, y0: by * sy, kx: bw / W * sx, ky: bh / H * sy, clip: {x: bx * sx, y: by * sy, w: bw * sx, h: bh * sy}}};
  }
  // The block as one SVG at the page's size, as before: o.note is its caption.
  async function domSVG(el, o = {}) { return compose(await capture(el, o), {...o, note: '', caption: o.note}).svg; }

  // ---------- the standard bar ----------
  function shareButton(k) { return `<button type="button" class="spot-sharebtn" data-share="${esc(k)}" aria-haspopup="dialog" aria-expanded="false">${SHARE_ICON}<span>Share</span></button>`; }
  const MORE_ICON = '<svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"><path d="M2 4h7M13 4h1M2 12h1M7 12h7"/><circle cx="11" cy="4" r="1.8"/><circle cx="5" cy="12" r="1.8"/></svg>';
  const LABEL = {png: 'PNG', svg: 'SVG', jpg: 'JPEG', pdf: 'PDF', csv: 'CSV', xlsx: 'Excel'};
  const TIPS = {png: 'Picture as PNG', svg: 'Picture as SVG, for editing', csv: 'Data as CSV, with column names for code', xlsx: 'Data as Excel, with plain column names'};
  // The bar under a chart: Save (pictures), Data (files) and More options (savepanel.js), then Share.
  //   o.formats: the quick buttons; o.more: false for no More options; o.label: the pictures' label.
  function bar(k, o = {}) {
    const d = document.createElement('div'); d.className = 'spot-bar' + (o.compact ? ' compact' : '') + (o.bottom ? ' bottom' : '');
    const f = o.formats || ['png', 'svg', 'csv'], pics = f.filter(x => !['csv', 'xlsx', 'json'].includes(x)), data = f.filter(x => ['csv', 'xlsx', 'json'].includes(x));
    const btn = x => `<button type="button" data-ssave="${esc(k)}" data-fmt="${x}" title="${esc(TIPS[x] || '')}">${LABEL[x] || x.toUpperCase()}</button>`;
    const more = o.more !== false && window.SPOTSave ? `<button type="button" class="spot-morebtn" data-smore="${esc(k)}" aria-haspopup="dialog">${MORE_ICON}<span>More options</span></button>` : '';
    d.innerHTML = (pics.length ? `<span class="save"><span class="lab">${esc(o.label || 'Save chart')}</span>${pics.map(btn).join('')}</span>` : '')
      + (data.length ? `<span class="save"><span class="lab">Data</span>${data.map(btn).join('')}</span>` : '')
      + `<span class="acts">${more}${shareButton(k)}</span>`;
    return d;
  }

  // ---------- the share menu ----------
  let menu = null, opener = null, cur = null;
  function note(msg) {
    let t = document.getElementById('spot-note');
    if (!t) { t = document.createElement('div'); t.id = 'spot-note'; t.className = 'spot-note'; t.setAttribute('role', 'status'); document.body.appendChild(t); }
    t.textContent = msg; t.hidden = false; clearTimeout(note.t); note.t = setTimeout(() => { t.hidden = true; }, 3000);
  }
  function close() {
    if (!menu || menu.hidden) return;
    menu.hidden = true;
    if (opener) { opener.setAttribute('aria-expanded', 'false'); opener.focus({preventScroll: true}); }
    opener = null; cur = null;
  }
  function place(btn) {
    const r = btn.getBoundingClientRect(), vw = innerWidth, vh = innerHeight;
    if (vw < 560) { menu.classList.add('sheet'); menu.style.left = menu.style.top = ''; return; }
    menu.classList.remove('sheet');
    const mw = menu.offsetWidth, mh = menu.offsetHeight;
    const x = Math.min(Math.max(8, r.right - mw), vw - mw - 8); let y = r.bottom + 6;
    if (y + mh > vh - 8) y = Math.max(8, r.top - mh - 6);
    menu.style.left = x + 'px'; menu.style.top = y + 'px';
  }
  function build() {
    menu = document.createElement('div'); menu.className = 'spot-share'; menu.hidden = true; menu.setAttribute('role', 'dialog'); menu.setAttribute('aria-label', 'Share');
    menu.innerHTML = `<div class="ss-hd"><b>Share</b><button type="button" class="ss-x" aria-label="Close">×</button></div>
      <div class="ss-link"><input type="text" readonly aria-label="Link to this view"><button type="button" class="ss-copy">${LINK_ICON}<span>Copy link</span></button></div>
      <div class="ss-nets">${NETS.map(([n, f]) => f ? `<a class="ss-net" data-net="${n}" target="_blank" rel="noopener noreferrer">${netIcon(n)}<span>${n}</span></a>` : `<button type="button" class="ss-net" data-net="${n}" aria-expanded="false">${netIcon(n)}<span>${n}</span></button>`).join('')}</div>
      <form class="ss-masto" hidden><label><span>Mastodon server</span><input type="text" inputmode="url" autocomplete="off" spellcheck="false" placeholder="mastodon.social"></label><button type="submit">Post</button></form>
      <button type="button" class="ss-more" hidden>${SHARE_ICON}<span>More apps</span></button>`;
    document.body.appendChild(menu);
    menu.querySelector('.ss-x').onclick = close;
    const inp = menu.querySelector('.ss-link input'); inp.addEventListener('focus', () => inp.select());
    menu.querySelector('.ss-copy').onclick = async e => {
      const b = e.currentTarget, u = inp.value; let ok = false;
      try { await navigator.clipboard.writeText(u); ok = true; } catch { inp.focus(); inp.select(); try { ok = document.execCommand('copy'); } catch {} }
      const l = b.querySelector('span'); l.textContent = ok ? 'Copied' : 'Press Ctrl+C'; clearTimeout(b.t); b.t = setTimeout(() => { l.textContent = 'Copy link'; }, 2200);
    };
    const mf = menu.querySelector('.ss-masto'), mb = menu.querySelector('[data-net="Mastodon"]');
    mb.onclick = () => { const o = mf.hidden; mf.hidden = !o; mb.setAttribute('aria-expanded', String(o)); if (o) { const i = mf.querySelector('input'); i.value = store.get('spot-masto') || ''; i.focus(); } place(opener); };
    mf.onsubmit = e => {
      e.preventDefault();
      const s = mf.querySelector('input').value.trim().replace(/^https?:\/\//, '').replace(/\/.*$/, '').replace(/^@?[^@]*@/, '');
      if (!/^[a-z0-9.-]+\.[a-z]{2,}$/i.test(s)) { mf.querySelector('input').focus(); return; }
      store.set('spot-masto', s); window.open(`https://${s}/share?text=${enc(cur.text + ' ' + cur.url)}`, '_blank', 'noopener');
    };
    menu.querySelector('.ss-more').onclick = async () => {
      const d = {title: cur.title, text: cur.text, url: cur.url};
      try { const f = cur.file; if (f && navigator.canShare && navigator.canShare({files: [f]})) d.files = [f]; await navigator.share(d); }
      catch (err) { if (err && err.name === 'AbortError') return; try { await navigator.share({title: cur.title, text: cur.text, url: cur.url}); } catch {} }
    };
    menu.addEventListener('keydown', e => {
      if (e.key === 'Escape') { e.stopPropagation(); close(); }
      if (e.key === 'Tab') {
        const f = [...menu.querySelectorAll('a,button,input')].filter(x => !x.closest('[hidden]') && x.offsetParent), a = f[0], z = f[f.length - 1];
        if (e.shiftKey && document.activeElement === a) { e.preventDefault(); z.focus(); } else if (!e.shiftKey && document.activeElement === z) { e.preventDefault(); a.focus(); }
      }
    });
    document.addEventListener('pointerdown', e => { if (menu && !menu.hidden && !menu.contains(e.target) && !e.target.closest('[data-share]')) close(); }, true);
    addEventListener('resize', () => { if (menu && !menu.hidden && opener) place(opener); });
    addEventListener('scroll', () => { if (menu && !menu.hidden && opener && !menu.classList.contains('sheet')) place(opener); }, {passive: true, capture: true});
  }
  function open(btn, k) {
    if (!menu) build();
    if (opener === btn && !menu.hidden) { close(); return; }
    if (opener) opener.setAttribute('aria-expanded', 'false');
    const P = k === 'page' ? {} : (api.page || {}); let title = '', url = pageURL();
    try { title = (P.title && P.title(k, btn)) || ''; } catch {}
    try { url = (P.link && P.link(k, btn)) || url; } catch {}
    title = (title || document.title).replace(/\s+/g, ' ').trim();
    const text = shareText(title);
    cur = {k, title, text, url, file: null};
    menu.querySelector('.ss-link input').value = url;
    menu.querySelectorAll('a.ss-net').forEach(a => { const f = NETS.find(n => n[0] === a.dataset.net)[1]; a.href = f(url, text); });
    menu.querySelector('.ss-masto').hidden = true; menu.querySelector('[data-net="Mastodon"]').setAttribute('aria-expanded', 'false');
    menu.querySelector('.ss-more').hidden = !navigator.share;
    // the picture is made now, so a phone's share sheet can open straight from the tap
    if (navigator.share && P.file) { const c = cur; Promise.resolve().then(() => P.file(k, 'png')).then(([n, d]) => { if (cur === c && d instanceof Blob) c.file = new File([d], n, {type: 'image/png'}); }).catch(() => {}); }
    opener = btn; btn.setAttribute('aria-expanded', 'true'); menu.hidden = false; place(btn);
    menu.querySelector('.ss-copy').focus({preventScroll: true});
  }

  document.addEventListener('click', async e => {
    const s = e.target.closest('[data-share]');
    if (s) { e.preventDefault(); open(s, s.dataset.share); if (s.dataset.net === 'Mastodon' && menu && !menu.hidden) menu.querySelector('[data-net="Mastodon"]').click(); return; }
    const m = e.target.closest('[data-smore]');
    if (m) { e.preventDefault(); window.SPOTSave?.open(m.dataset.smore, m); return; }
    const b = e.target.closest('[data-ssave]'); if (!b) return;
    const P = api.page; if (!P || !P.file) return;
    b.disabled = true;
    try { const result = await P.file(b.dataset.ssave, b.dataset.fmt); if (result) download(result[0], result[1]); }
    catch (err) { console.error(err); note("Couldn't build that file. Try another format."); }
    finally { b.disabled = false; }
  });
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });

  // ---------- share this page ----------
  const pageURL = () => { const u = new URL(location.href); return u.toString(); };
  const shareText = t => { t = (t || document.title).replace(/\s+/g, ' ').trim(); return /SPOT/.test(t) ? t : `${t} | ${SITE}`; };
  function row(host) {
    if (host.dataset.ready) return; host.dataset.ready = '1';
    host.innerHTML = `<button type="button" class="sps-copy">${LINK_ICON}<span>Copy link</span></button>
      ${NETS.map(([n, f]) => f ? `<a class="sps-net" data-net="${n}" href="#" target="_blank" rel="noopener noreferrer" aria-label="${n}" title="${n}">${netIcon(n)}</a>` : `<button type="button" class="sps-net" data-net="${n}" data-share="page" aria-label="${n}" title="${n}">${netIcon(n)}</button>`).join('')}
      <button type="button" class="sps-more" data-share="page" aria-label="More ways to share" title="More">${SHARE_ICON}</button>`;
    // links are built when used, so they carry the view as it is then
    host.addEventListener('click', e => { const a = e.target.closest('a.sps-net'); if (!a) return; const f = NETS.find(n => n[0] === a.dataset.net)[1]; a.href = f(pageURL(), shareText(document.title)); }, true);
    host.querySelector('.sps-copy').onclick = async e => {
      const b = e.currentTarget, l = b.querySelector('span'), u = pageURL(); let ok = false;
      try { await navigator.clipboard.writeText(u); ok = true; } catch {}
      if (!ok) { open(b, 'page'); return; }
      l.textContent = 'Copied'; clearTimeout(b.t); b.t = setTimeout(() => { l.textContent = 'Copy link'; }, 2200);
    };
  }
  const ready = () => document.querySelectorAll('[data-share-row]').forEach(row);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', ready); else ready();
  return Object.assign(api, {HOLE, download, svgToPNG, svgCanvas, domSVG, capture, compose, render, pdf, withDPI, crc32, fitPixels, csv, slug, wrap, bar, shareButton, note, open, row, esc});
})();
