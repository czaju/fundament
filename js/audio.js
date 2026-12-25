// Dźwięki syntezowane na żywo, bez plików.
(function () {
  'use strict';
  let ac = null, out = null, amb = null, on = true, next = 0, stale = false;
  try { on = localStorage.getItem('fundament-dzwiek') !== '0'; } catch (e) { /* brak pamięci */ }
  const resume = () => { if (ac && ac.state !== 'running' && ac.state !== 'closed') ac.resume().catch(() => {}); };
  // iOS po powrocie z innej aplikacji potrafi zgłaszać 'running', choć nic nie słychać, a resume() nie pomaga.
  // Dlatego po pobycie w tle albo przerwaniu (rozmowa, Siri, reklama) pierwsze dotknięcie buduje dźwięk od nowa.
  // Robi to koniec dotknięcia, bo dopiero jego iOS uznaje za gest.
  function wake(e) {
    if (ac && stale && e.type !== 'pointerdown') { const old = ac; ac = null; old.onstatechange = null; old.close().catch(() => {}); }
    if (ac) { resume(); return; }
    stale = false; const C = window.AudioContext || window.webkitAudioContext; if (!C) return;
    ac = new C(); ac.onstatechange = () => { if (ac && ac.state === 'interrupted') stale = true; }; out = ac.createGain(); out.gain.value = on ? 0.5 : 0; out.connect(ac.destination);
    const b = ac.createBuffer(1, ac.sampleRate * 3, ac.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { l = l * 0.985 + (Math.random() * 2 - 1) * 0.015; d[i] = l * 3; }
    const s = ac.createBufferSource(); s.buffer = b; s.loop = true; amb = ac.createGain(); amb.gain.value = 0.05; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 420; s.connect(f); f.connect(amb); amb.connect(out); s.start(); resume();
  }
  function tone(f, t, len, v, type, f2) { if (!ac) return; const o = ac.createOscillator(), g = ac.createGain(), a = ac.currentTime + t; o.type = type || 'sine'; o.frequency.setValueAtTime(f, a); if (f2) o.frequency.exponentialRampToValueAtTime(f2, a + len); g.gain.setValueAtTime(0.0001, a); g.gain.exponentialRampToValueAtTime(v, a + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, a + len); o.connect(g); g.connect(out); o.start(a); o.stop(a + len + 0.02); }
  function noise(t, len, v, fr, q) { if (!ac) return; const n = Math.floor(ac.sampleRate * len), b = ac.createBuffer(1, n, ac.sampleRate), d = b.getChannelData(0); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2); const s = ac.createBufferSource(); s.buffer = b; const f = ac.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = fr; f.Q.value = q || 1; const g = ac.createGain(); g.gain.value = v; s.connect(f); f.connect(g); g.connect(out); s.start(ac.currentTime + t); }
  const fx = {
    click() { tone(620, 0, 0.05, 0.08, 'triangle'); },
    cash() { tone(1180, 0, 0.09, 0.1, 'triangle'); tone(1570, 0.07, 0.16, 0.1, 'triangle'); },
    ok() { tone(520, 0, 0.09, 0.1, 'triangle'); tone(780, 0.08, 0.14, 0.1, 'triangle'); },
    err() { tone(190, 0, 0.16, 0.14, 'sawtooth', 120); },
    bell() { tone(880, 0, 0.5, 0.1); tone(1320, 0, 0.4, 0.05); tone(880, 0.22, 0.6, 0.1); },
    done() { [523, 659, 784, 1047].forEach((f, i) => { tone(f, i * 0.11, 0.34, 0.11, 'triangle'); tone(f / 2, i * 0.11, 0.34, 0.07); }); },
    // okrzyk trybun i bas z koncertu, tym głośniej, im bliżej kamera
    cheer(v) { if (!on || v < 0.05) return; for (let i = 0; i < 9; i++) noise(i * 0.22, 0.9, 0.16 * v * Math.sin((i + 1) / 10 * Math.PI), 700 + (i % 3) * 260, 0.8); },
    beat(v) { if (!on || v < 0.12) return; tone(62, 0, 0.16, 0.2 * v, 'sine', 42); noise(0.24, 0.03, 0.03 * v, 5200, 2); },
    truck() { tone(72, 0, 0.9, 0.12, 'sawtooth', 58); noise(0.8, 0.35, 0.12, 2600, 0.7); },
  };
  // odgłosy budowy zależne od etapu i przybliżenia kamery
  function site(stage, vol, dt, speed) {
    if (!ac || !on || !speed || vol < 0.03) return; next -= dt * Math.min(2, speed); if (next > 0) return; next = 0.25 + Math.random() * 1.1;
    const v = vol * 0.2;
    if (stage === 'ziemne' || stage === 'rozb') { tone(60 + Math.random() * 16, 0, 0.7, v * 0.8, 'sawtooth', 48); if (Math.random() < 0.4) noise(0.2, 0.4, v, 420, 0.8); }
    else if (stage === 'fund') { noise(0, 0.8, v * 0.5, 260, 0.6); }
    else if (stage === 'konstr') { noise(0, 0.06, v * 1.4, 1700, 3); tone(1250 + Math.random() * 300, 0, 0.05, v * 0.4, 'square'); }
    else if (stage === 'dach') { [0, 0.16, 0.32].forEach((t) => { noise(t, 0.05, v * 1.5, 950, 3); tone(240, t, 0.05, v * 0.7, 'triangle'); }); }
    else { noise(0, 0.5, v * 0.5, 3100, 5); }
  }
  let bird = 3;
  function ambient(dt, night, rain) { if (!ac || !on) return; amb.gain.setTargetAtTime(rain ? 0.2 : 0.05, ac.currentTime, 1.2); bird -= dt; if (bird < 0) { bird = 3 + Math.random() * 8; if (!rain && night < 0.4) { const f = 2300 + Math.random() * 900; for (let i = 0; i < 3 + Math.random() * 3; i++) tone(f + Math.random() * 300, i * 0.11, 0.08, 0.014, 'sine', f * 1.25); } } }
  function toggle() { on = !on; if (out) out.gain.value = on ? 0.5 : 0; try { localStorage.setItem('fundament-dzwiek', on ? '1' : '0'); } catch (e) { /* brak pamięci */ } return on; }
  for (const e of ['pointerdown', 'pointerup', 'keydown']) addEventListener(e, wake, { capture: true });
  document.addEventListener('visibilitychange', () => { if (!ac) return; if (document.hidden) { stale = true; ac.suspend().catch(() => {}); } else resume(); }); // w tle cisza
  window.Sfx = Object.assign(fx, { site, ambient, toggle });
  Object.defineProperty(fx, 'on', { get: () => on });
})();
