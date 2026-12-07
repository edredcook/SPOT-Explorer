'use strict';
// Saved clips: MP4 and GIF from the Save and download panel (Ed, 6 Dec 2026: "build the mp4s and the gifs"; 15 seconds and
// looping by default), for PowerPoint, Keynote, email and chat. Everything is made in the visitor's browser, frame by frame,
// at the clip's own size, not recorded from the screen, so a slow computer still gives a smooth clip.
//   The still parts (title, key, caption, background) come from the picture engine (share.js compose) once, in two layers: under
//   and over the moving parts (the holes). Each frame the chart's film sets the scene and paints its moving parts into the holes.
//   MP4: H.264 through the browser's own encoder (WebCodecs), packed into an .mp4 by Mediabunny (MPL-2.0, web/vendor/), which is
//   only downloaded when a video is saved. GIF: web/gif.js in a background worker.
// SPOTClip.make(job) -> Blob; SPOTClip.play(job) -> stop(), the same frames shown live in a canvas (the panel's preview);
// SPOTClip.canMP4() -> Promise<boolean>.
//   job: {fmt: 'mp4' | 'gif', w, h (even), fps, seconds, loop, parts (the still layers as canvases w x h, null where empty: one
//   under the first hole, then one after each hole), layers (compose's: x0, y0, kx, ky, clip), holes (capture's), film,
//   onProgress(done, total), signal (an AbortSignal)}
//   film (the chart's, save.js): {begin(), frame(u, dt) sets the scene u of the way through, loading() (optional: not ready yet,
//   so wait and set it again), paint(g, put, i, box) draws hole i, end()}; begin and frame may return promises.
//   put(g, hole, picture): draws a hole (its node, or its number in job.holes) in its place, as the picture (a canvas) if given,
//   else as the node itself (a canvas such as the globe's); box(i): hole i's place in the frame, {x, y, w, h} in pixels.
window.SPOTClip = (function () {
  const VENDOR = '/static/vendor/', MEDIABUNNY = VENDOR + 'mediabunny-1.66.5.min.mjs';
  // Mediabunny's helper workers start from this site's own file, as the site's Content-Security-Policy asks (not blob: addresses)
  globalThis[Symbol.for('mediabunny:workerUrl')] = VENDOR + 'mediabunny-1.66.5.worker.js';
  let lib = null;
  const mediabunny = () => lib || (lib = import(MEDIABUNNY).catch(e => { lib = null; throw e; }));
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  const stopped = () => { const e = new Error('Stopped'); e.name = 'AbortError'; return e; };

  // H.264 at slide size, in this browser? (Chrome, Edge, Safari 16.4 and later, Firefox 130 and later on a computer.)
  let can = null;
  function canMP4() {
    if (can) return can;
    can = (async () => {
      if (typeof VideoEncoder === 'undefined' || typeof VideoFrame === 'undefined') return false;
      for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']) {
        try { if ((await VideoEncoder.isConfigSupported({codec, width: 1920, height: 1080, bitrate: 6e6, framerate: 30})).supported) return true; } catch { /* try the next */ }
      }
      return false;
    })();
    return can;
  }

  // One frame: the still layers, with each hole's moving part between them, clipped to the chart's box.
  function painter(job, g, scale = 1) {
    const L = job.layers, holes = job.holes || [], byNode = new Map(holes.map(h => [h.node, h]));
    const put = (ctx, node, src) => {
      const h = typeof node === 'number' ? holes[node] : byNode.get(node); if (!h) return;
      if (!src && typeof node === 'number') node = h.node;
      const img = src || node; if (!img || !img.width || !img.height) return;
      ctx.drawImage(img, L.x0 + L.kx * h.x, L.y0 + L.ky * h.y, L.kx * h.w, L.ky * h.h);
    };
    const box = i => { const h = holes[i]; return h ? {x: L.x0 + L.kx * h.x, y: L.y0 + L.ky * h.y, w: L.kx * h.w, h: L.ky * h.h} : null; };
    return () => {
      g.setTransform(scale, 0, 0, scale, 0, 0);
      g.clearRect(0, 0, job.w, job.h);
      job.parts.forEach((part, i) => {
        if (part) g.drawImage(part, 0, 0, job.w, job.h);
        if (i >= holes.length) return;
        g.save(); g.beginPath(); g.rect(L.clip.x, L.clip.y, L.clip.w, L.clip.h); g.clip();
        job.film.paint(g, put, i, box);
        g.restore();
      });
    };
  }
  // the scene u of the way through, waiting (up to 6 s a frame) for map squares still on their way
  async function scene(film, u, dt, signal) {
    await film.frame(u, dt);
    for (let waited = 0; film.loading?.() && waited < 6000; waited += 60) {
      if (signal?.aborted) throw stopped();
      await sleep(60); await film.frame(u, dt);
    }
  }

  async function make(job) {
    const {w, h, fps} = job, n = Math.max(1, Math.round(job.seconds * fps)), dt = 1 / fps;
    const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
    const g = cv.getContext('2d', {alpha: false, willReadFrequently: job.fmt === 'gif'}), draw = painter(job, g);
    const tick = i => job.onProgress?.(i, n);
    await job.film.begin?.();
    try {
      if (job.fmt === 'gif') return await gif(job, n, dt, g, draw, tick);
      return await mp4(job, n, dt, cv, draw, tick);
    } finally { await job.film.end?.(); }
  }

  async function mp4(job, n, dt, cv, draw, tick) {
    const M = await mediabunny(), sig = job.signal;
    const out = new M.Output({format: new M.Mp4OutputFormat({fastStart: 'in-memory'}), target: new M.BufferTarget()});
    const src = new M.CanvasSource(cv, {codec: 'avc', quality: M.QUALITY_HIGH, keyFrameInterval: 2});
    out.addVideoTrack(src, {frameRate: job.fps});
    await out.start();
    try {
      for (let i = 0; i < n; i++) {
        if (sig?.aborted) throw stopped();
        await scene(job.film, i / n, dt, sig);
        draw();
        await src.add(i * dt, dt);
        tick(i + 1);
      }
      await out.finalize();
    } catch (e) { try { await out.cancel(); } catch { /* already closed */ } throw e; }
    return new Blob([out.target.buffer], {type: 'video/mp4'});
  }

  async function gif(job, n, dt, g, draw, tick) {
    const {w, h} = job, sig = job.signal, worker = new Worker('/static/gif.js');
    const waiting = [];
    let done = null, failed = null, inFlight = 0;
    worker.onmessage = e => {
      const m = e.data;
      if (m.type === 'ack') { inFlight--; waiting.shift()?.(); }
      else if (m.type === 'done') done?.(m.blob);
      else if (m.type === 'error') { failed = new Error(m.message); waiting.splice(0).forEach(f => f()); done?.(null); }
    };
    try {
      // one palette for the whole clip, from a few frames across it
      const samples = [];
      for (const u of [0, .2, .4, .6, .8]) { await scene(job.film, u, dt, sig); draw(); samples.push(g.getImageData(0, 0, w, h).data); }
      worker.postMessage({type: 'start', w, h, loop: job.loop !== false, dither: job.dither ?? 0, samples}, samples.map(s => s.buffer));
      // delays in hundredths of a second, rounded so the clip keeps its length
      const delay = i => Math.round((i + 1) * 100 / job.fps) - Math.round(i * 100 / job.fps);
      for (let i = 0; i < n; i++) {
        if (sig?.aborted) throw stopped();
        if (failed) throw failed;
        await scene(job.film, i / n, dt, sig);
        draw();
        const data = g.getImageData(0, 0, w, h).data;
        // no more than four frames waiting in the worker, so memory stays low
        while (inFlight >= 4 && !failed) await new Promise(r => waiting.push(r));
        inFlight++;
        worker.postMessage({type: 'frame', data: data.buffer, delay: delay(i)}, [data.buffer]);
        tick(i + 1);
      }
      if (failed) throw failed;
      const blob = await new Promise(r => { done = r; worker.postMessage({type: 'end'}); });
      if (failed || !blob) throw failed || new Error('GIF');
      return blob;
    } finally { worker.terminate(); }
  }

  // The clip playing in a canvas, live, at its real speed (the panel's preview); returns stop().
  function play(job) {
    const cv = job.canvas, scale = cv.width / job.w, g = cv.getContext('2d'), draw = painter(job, g, scale);
    let raf = 0, t0 = 0, last = 0, on = true, ready = false;
    const step = async now => {
      if (!on) return;
      if (!t0) { t0 = now; last = now; }
      const u = ((now - t0) / 1000 / job.seconds) % 1, dt = Math.min(0.1, (now - last) / 1000); last = now;
      try { await job.film.frame(u, dt); if (on) draw(); } catch (e) { console.error(e); stop(); return; }
      if (on) raf = requestAnimationFrame(step);
    };
    Promise.resolve(job.film.begin?.()).then(() => { ready = true; if (on) raf = requestAnimationFrame(step); else job.film.end?.(); }, e => { console.error(e); on = false; });
    function stop() { if (!on) return; on = false; cancelAnimationFrame(raf); if (ready) job.film.end?.(); }
    return stop;
  }

  // The biggest MP4 frame this browser's H.264 encoder takes, for the panel's Resolution: {w, h} of 4K, 1440p or 1080p (High, Main
  // or Baseline profile at the level that size needs, as Mediabunny asks for it), or null with none.
  let big = null;
  function mp4Max() {
    if (big) return big;
    big = (async () => {
      if (typeof VideoEncoder === 'undefined') return null;
      for (const [w, h, level] of [[3840, 2160, '33'], [2560, 1440, '32'], [1920, 1080, '28']]) {
        for (const profile of ['6400', '4d00', '4200']) {
          try { if ((await VideoEncoder.isConfigSupported({codec: `avc1.${profile}${level}`, width: w, height: h, bitrate: 2e7, framerate: 30})).supported) return {w, h}; } catch { /* try the next */ }
        }
      }
      return null;
    })();
    return big;
  }

  return {make, play, canMP4, mp4Max};
})();
