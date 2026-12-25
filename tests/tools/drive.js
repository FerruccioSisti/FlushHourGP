// Runs inside a page: steers with real key events, so the tests go through the same input code as a person.
// Reads the public view of the race. Call with { items: true } to press E whenever there is an item.
window.__drive = (opt = {}) => {
  clearInterval(window.__driver);
  const held = {}, key = (code, on) => { if (!!held[code] !== on) { held[code] = on; document.body.dispatchEvent(new KeyboardEvent(on ? 'keydown' : 'keyup', { code, bubbles: true, cancelable: true })); } };
  window.__driver = setInterval(() => {
    const v = window.__fhgp.stage.view;
    if (!v || v.me < 0 || document.body.className.indexOf('racing') < 0) return;
    const k = v.karts[v.me], n = v.track.N, h = v.track.dir[((Math.floor(k.prog) + 7) % n + n) % n], want = opt.lane ?? 0;
    const e0 = h - k.a - (k.off - want) * 0.006, e = Math.atan2(Math.sin(e0), Math.cos(e0));
    key('KeyW', !opt.stop); key('KeyA', e < -0.05); key('KeyD', e > 0.05); key('Space', !!opt.drift && Math.abs(e) > 0.2);
    if (opt.items && k.item) { key('KeyE', true); key('KeyE', false); }
  }, 25);
};
