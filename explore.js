// Explore Skunkworks: Skunkie comes apart along his joints, then his pieces rebuild themselves into each
// service and finally back into him. Plain WebGL 2, no libraries (the CSP allows same-origin scripts only).
//
// How it works
// - The page scrolls normally. Scroll position is turned into one number, the "story position":
//   even steps are holds (a scene at rest), odd steps are the changes between scenes.
// - A scene is a list of panels: a picture, a place in 3D and a size. Between scenes every panel is cut into
//   chips; each chip flies from its place in the old scene to its place in the new one, and swaps picture on the way.
// - If the reader stops mid-change, the change finishes by itself. The page is never scrolled for them.
// Artwork: assets/explore/parts.webp from scripts/explore/cut_parts.py. Without WebGL 2, or with reduced
// motion, the page shows the still pictures already in the HTML instead.
(() => {
  const page = document.querySelector('.explore');
  const stage = page?.querySelector('.xp-stage');
  const canvas = stage?.querySelector('canvas');
  if (!canvas || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const gl = canvas.getContext('webgl2', {alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'high-performance'});
  if (!gl) return;
  page.classList.add('is-live');

  const steps = [...page.querySelectorAll('.xp-step')];
  const trail = [...page.querySelectorAll('.xp-trail a')];
  const tags = [...stage.querySelectorAll('.xp-tag')];
  const small = matchMedia('(max-width:800px)');

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = t => t * t * t * (t * (t * 6 - 15) + 10);
  const out = t => 1 - (1 - t) ** 3;
  const part = (t, a, b) => clamp((t - a) / (b - a));
  const rad = Math.PI / 180;

  /* ---------- The pictures ---------- */

  // name: [x, y, width, height] in the sheet, then where it sits in the 800 x 1280 drawing (printed by cut_parts.py)
  const SHEET = [1200, 920];
  const PARTS = {
    legs: [0, 0, 593, 521, 70, 737], head: [597, 0, 519, 503, 52, 22], armL: [0, 525, 362, 267, -95, 522],
    armR: [366, 525, 320, 277, 430, 497], torso: [690, 525, 281, 364, 226, 461], tail: [975, 525, 213, 353, 513, 674],
  };
  const ART = .72;  // stage units per pixel of the drawing. The stage is about 1080 x 980 units.
  const WHITE = '#eceef0', INK = '#17181b', DARK = '#1d1f23', BLUE = '#14b4f0', DEEP = '#08749e';

  // Interface pictures, drawn once into one sheet. Sizes are in stage units.
  const round = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };
  const word = (c, text, x, y, size, colour = INK, weight = 600, align = 'left') => {
    c.font = `${weight} ${size}px Geist, Arial, sans-serif`;
    c.letterSpacing = size > 30 ? `${-size * .035}px` : `${-size * .01}px`;
    c.textAlign = align; c.textBaseline = 'alphabetic'; c.fillStyle = colour; c.fillText(text, x, y);
  };
  const stroke = (c, colour, width, path) => {
    c.save(); c.strokeStyle = colour; c.lineWidth = width; c.lineCap = c.lineJoin = 'round'; c.stroke(new Path2D(path)); c.restore();
  };
  const icon = (c, name, x, y, size, colour) => {
    c.save(); c.translate(x, y); c.scale(size / 24, size / 24);
    stroke(c, colour, 1.9, {
      mail: 'M3 5.5h18v13H3zM3.5 6.5l8.5 6.5 8.5-6.5', tick: 'M4.5 12.5l5 5 10-11', pen: 'M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19zM14 6.5l3.5 3.5',
      person: 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4.5 3.5-7 8-7s8 2.500 8 7', bag: 'M5 8h14l1 13H4zM8.500 10V6.500a3.500 3.500 0 0 1 7 0V10',
      date: 'M4 5.500h16V20H4zM4 10h16M8 3v4M16 3v4', pin: 'M12 21s7-6.500 7-11.500a7 7 0 0 0-14 0C5 14.500 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z',
      file: 'M3 7V5.500h6l2 2.500h10v11H3z', laptop: 'M5 5h14v10H5zM2 19h20', shield: 'M12 3l7.500 3v6c0 4.500-3 7.500-7.500 9-4.500-1.500-7.500-4.500-7.500-9V6zM8.500 12l2.500 2.500 4.500-5',
      cloud: 'M7 18.500a4.200 4.200 0 0 1-.500-8.400A6 6 0 0 1 18 9.500a4.500 4.500 0 0 1-.500 9zM12 16v-5M9.800 13l2.200-2.200 2.200 2.200',
    }[name]);
    c.restore();
  };
  const plate = (c, w, h, r, fill, line) => {
    round(c, 1, 1, w - 2, h - 2, r); c.fillStyle = fill; c.fill();
    c.lineWidth = 2; c.strokeStyle = line; c.stroke();
  };
  const light = (c, w, h, r = 22) => plate(c, w, h, r, WHITE, '#cdd1d6');
  const dark = (c, w, h, r = 22) => plate(c, w, h, r, DARK, '#3b3e45');
  const card = (name, title, sub, tone = light) => (c, w, h) => {
    tone(c, w, h);
    const ink = tone === light ? INK : WHITE, mute = tone === light ? '#54575d' : '#a9adb5';
    icon(c, name, 22, 22, 40, tone === light ? DEEP : BLUE);
    word(c, title, 22, h - 48, 28, ink);
    word(c, sub, 22, h - 20, 20, mute, 450);
  };
  const module = (title, tone, right, below, body) => (c, w, h) => {  // keeps clear of the corner that the core covers
    tone(c, w, h, 26);
    const ink = tone === light ? INK : WHITE;
    c.save(); c.translate(right ? 130 : 30, below ? 34 : 0);
    word(c, title, 0, 54, 34, ink);
    body(c, w - 160, ink, tone === light ? '#c9cdd2' : '#3d4148', tone === light ? DEEP : BLUE);
    c.restore();
  };
  const slab = (name, title, tone) => (c, w, h) => {
    tone(c, w, h, 3);
    icon(c, name, 26, h / 2 - 17, 34, tone === light ? DEEP : BLUE);
    word(c, title, 78, h / 2 + 10, 30, tone === light ? INK : WHITE);
    c.fillStyle = BLUE; round(c, w - 92, h / 2 - 5, 62, 10, 5); c.fill();
  };
  const MW = 440, MH = 330, SW = 760, SH = 62, SD = 330;
  const DRAW = {
    window: [860, 560, (c, w, h) => {
      plate(c, w, h, 24, '#f7f8f9', '#cdd1d6');
      c.save(); round(c, 1, 1, w - 2, h - 2, 24); c.clip();
      c.fillStyle = '#dfe2e6'; c.fillRect(0, 0, w, 52);
      for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(32 + i * 24, 26, 7, 0, 7); c.fillStyle = ['#1d1f23', '#8a8f97', BLUE][i]; c.fill(); }
      round(c, 120, 11, 420, 30, 15); c.fillStyle = '#f7f8f9'; c.fill();
      word(c, 'yourbusiness.com.au', 142, 33, 19, '#54575d', 450);
      c.restore();
      word(c, 'Your business', 44, 106, 25);
      ['Services', 'Shop', 'Contact'].forEach((t, i) => word(c, t, [232, 326, 388][i], 106, 20, '#54575d', 450));
      ['Easy to find.', 'Easy to book.'].forEach((t, i) => word(c, t, 44, 208 + i * 66, 64));
      word(c, 'What you do, what it costs', 44, 322, 24, '#54575d', 430);
      word(c, 'and how to get in touch.', 44, 352, 24, '#54575d', 430);
    }],
    button: [190, 60, (c, w, h) => { plate(c, w, h, 14, INK, INK); word(c, 'Book a time', w / 2, 39, 25, '#fff', 600, 'center'); }],
    photo: [340, 330, (c, w, h) => {
      const g = c.createLinearGradient(0, 0, w, h); g.addColorStop(0, '#bfe9fa'); g.addColorStop(1, '#4fc0ea');
      plate(c, w, h, 24, g, '#e2f6fd');
    }],
    portrait: [360, 380, c => c.drawImage(art.wave, 40, 10, 720, 760, 0, 0, 360, 380)],  // waving, cut off at the foot of the photo
    shop: [256, 136, card('bag', 'Online shop', 'Sell day and night')],
    bookings: [256, 136, card('date', 'Bookings', 'Into your calendar', dark)],
    google: [256, 136, card('pin', 'Google listing', 'Found on the map')],
    phone: [200, 400, (c, w, h) => {
      plate(c, w, h, 34, DARK, '#4a4e56');
      round(c, 11, 11, w - 22, h - 22, 25); c.fillStyle = '#f7f8f9'; c.fill();
      round(c, w / 2 - 28, 20, 56, 9, 5); c.fillStyle = DARK; c.fill();
      word(c, 'Easy to find.', 26, 78, 23); word(c, 'Easy to book.', 26, 105, 23);
      round(c, 26, 126, w - 52, 106, 14); c.fillStyle = '#8fd8f3'; c.fill();
      c.drawImage(art.wave, 30, 10, 740, 530, 33, 134, 137, 98);
      round(c, 26, 248, w - 52, 46, 12); c.fillStyle = INK; c.fill(); word(c, 'Book a time', w / 2, 278, 20, '#fff', 600, 'center');
      ['Call', 'Directions'].forEach((t, i) => { round(c, 26 + i * 64, 308, i ? 84 : 56, 40, 10); c.fillStyle = '#dfe2e6'; c.fill(); word(c, t, 26 + i * 64 + (i ? 42 : 28), 334, 16, INK, 550, 'center'); });
    }],
    lines: [1060, 900, (c) => {
      c.setLineDash([3, 15]);
      for (const d of ROUTE) {
        const [a, b, e, f] = d.map(([x, y]) => `${x + 530} ${450 - y}`);
        stroke(c, BLUE, 5, `M${a}C${b} ${e} ${f}`);
      }
      c.setLineDash([]);
    }],
    enquiry: [264, 176, card('mail', 'New enquiry', 'From your website')],
    reply: [300, 188, card('pen', 'Reply drafted', 'AI writes a first version', dark)],
    approve: [264, 176, card('person', 'You approve it', 'You press send')],
    saved: [430, 124, (c, w, h) => {
      dark(c, w, h); icon(c, 'person', 26, 34, 52, BLUE);
      word(c, 'Customer list updated', 98, 58, 27, WHITE); word(c, 'No typing it in twice', 98, 88, 21, '#a9adb5', 450);
    }],
    token: [84, 84, (c, w, h) => { plate(c, w, h, 24, BLUE, '#a5e6fd'); icon(c, 'mail', 19, 19, 46, '#04202c'); }],
    tick: [54, 54, (c, w, h) => { plate(c, w, h, 27, BLUE, '#a5e6fd'); icon(c, 'tick', 12, 12, 30, '#04202c'); }],
    quote: [MW, MH, module('Quote tool', light, 0, 0, (c, w, ink, line, hue) => {
      ['Labour', 'Materials', 'Travel'].forEach((t, i) => {
        word(c, t, 0, 108 + i * 48, 25, ink, 450);
        stroke(c, line, 8, `M${150} ${100 + i * 48}H${150 + [110, 70, 40][i]}`);
      });
      round(c, 0, 234, 180, 58, 14); c.fillStyle = hue; c.fill(); word(c, 'Send quote', 90, 271, 25, '#fff', 600, 'center');
    })],
    jobs: [MW, MH, module('Job tracker', dark, 1, 0, (c, w, ink, line, hue) => {
      ['Quoted', 'Booked', 'Finished'].forEach((t, i) => {
        round(c, 0, 80 + i * 72, w + 4, 58, 13); c.fillStyle = '#2b2e34'; c.fill();
        word(c, t, 22, 118 + i * 72, 25, ink, 500);
        c.beginPath(); c.arc(w - 28, 109 + i * 72, 15, 0, 7); c.fillStyle = i < 2 ? hue : line; c.fill();
        if (i < 2) icon(c, 'tick', w - 38, 99 + i * 72, 20, '#04202c');
      });
    })],
    client: [MW, MH, module('Client portal', dark, 0, 1, (c, w, ink, line, hue) => {
      [['tick', 'Approve a quote'], ['mail', 'Send a message'], ['file', 'Get an invoice']].forEach(([n, t], i) => {
        icon(c, n, 0, 86 + i * 62, 34, hue); word(c, t, 52, 112 + i * 62, 25, ink, 450);
      });
    })],
    board: [MW, MH, module('Dashboard', light, 1, 1, (c, w, ink, line, hue) => {
      [['M', 92], ['T', 128], ['W', 78], ['T', 150], ['F', 112]].forEach(([t, v], i) => {
        round(c, i * 56, 232 - v, 38, v, 9); c.fillStyle = i === 3 ? hue : line; c.fill();
        word(c, t, i * 56 + 19, 264, 22, '#54575d', 500, 'center');
      });
    })],
    s0: [SW, SH, slab('cloud', 'Backups', dark)], s1: [SW, SH, slab('shield', 'Security', light)], s2: [SW, SH, slab('laptop', 'Devices', dark)],
    s3: [SW, SH, slab('file', 'Files', light)], s4: [SW, SH, slab('mail', 'Email', dark)],
    topL: [SW / 2, SD / 2, (c, w, h) => { c.fillStyle = '#b9bdc4'; c.fillRect(0, 0, w, h); }],
    topD: [SW / 2, SD / 2, (c, w, h) => {
      c.fillStyle = '#33373e'; c.fillRect(0, 0, w, h);
      c.strokeStyle = BLUE; c.lineWidth = 3; round(c, 12, 10, w - 24, h - 20, 12); c.stroke();
    }],
    sideL: [40, 12, (c, w, h) => { c.fillStyle = '#8f949c'; c.fillRect(0, 0, w, h); }],
    sideD: [40, 12, (c, w, h) => { c.fillStyle = '#0f1012'; c.fillRect(0, 0, w, h); }],
  };
  // The enquiry's trip: left hand, Skunkie, right hand, customer list (curves in stage units)
  const ROUTE = [
    [[-392, 110], [-392, -60], [-250, -100], [-110, -100]],
    [[110, -100], [250, -100], [392, -60], [392, 110]],
    [[500, 120], [560, -240], [420, -372], [215, -372]],
  ];

  /* ---------- The scenes ---------- */

  const pose = (id, tex, x, y, z, w, h, more) => ({id, tex, x, y, z, w, h, rx: 0, ry: 0, rz: 0, a: 1, ...more});
  const ui = (id, x, y, z, more = {}) => {
    const [w, h] = DRAW[id], s = more.s || 1;
    return pose(id, 'ui', x, y, z, w * s, h * s, {pic: id, deep: 12, shadow: .5, ...more});
  };
  const limb = (id, x, y, z, s, more) => {
    const [, , w, h] = PARTS[id];
    return pose(id, 'parts', x, y, z, w * ART * s, h * ART * s, {pic: id, relief: (id === 'head' ? 44 : 78) * s, ...more});
  };
  // how far each part travels when he comes apart: x, y, z, turn
  const APART = {
    tail: [128, -34, -90, -9], legs: [0, -62, 10, 0], armL: [-84, 4, 70, 6], torso: [0, 0, 0, 0], armR: [100, 4, 70, -6], head: [0, 62, 110, 3],
  };
  const skunkie = k => {
    const s = mix(1, .84, k);
    return Object.keys(APART).map((id, i) => {
      const [, , w, h, ax, ay] = PARTS[id], [dx, dy, dz, turn] = APART[id];
      const e = out(part(k, i * .03, .85 + i * .03));
      return limb(id, ((ax + w / 2 - 385) * ART + dx * e) * s, ((640 - ay - h / 2) * ART + dy * e) * s + 6, dz * e, s, {rz: turn * e});
    });
  };
  const along = ([a, b, c, d], t) => [0, 1].map(i => {
    const u = 1 - t;
    return u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i];
  });

  const SCENES = [
    // 0: whole, coming apart as soon as the reader scrolls. 1: in parts.
    {panels: () => skunkie(0), floor: 1, yaw: () => -5},
    {panels: () => skunkie(1), yaw: h => mix(5, -5, h)},
    // 2: his face fronts a website; then it fits a phone
    {panels: h => {
      const p = ease(part(h, .2, .75));
      return [
        ...(p < .5 ? [ui('phone', mix(250, 425, p), mix(-60, -150, p), mix(-70, 150, p), {ry: Math.sin(p * Math.PI) * 24})] : []),
        ui('window', -55, 55, 0),
        ui('photo', 180, 95, 40),
        ui('portrait', 180, 120, 46, {deep: 0, shadow: 0}),
        limb('head', 135.7, 178.2, 47, .5 / ART, {relief: 0, ghost: 1}),  // where his travelling head lands: exactly over the portrait
        ui('button', -344, -100, 34),
        ui('shop', -352, -240, 62), ui('bookings', -78, -240, 62), ui('google', 196, -240, 62),
        ...(p >= .5 ? [ui('phone', mix(250, 425, p), mix(-60, -150, p), mix(-70, 150, p), {ry: Math.sin(p * Math.PI) * 24})] : []),
      ];
    }, yaw: h => mix(15, -9, ease(h)), pitch: () => 4},
    // 3: his hands pass an enquiry along: in, drafted, approved, filed
    {panels: h => {
      const t = part(h, .06, .9) * 3, leg = Math.min(2, Math.floor(t)), f = ease(part(t - leg, .16, .9));
      const [x, y] = along(ROUTE[leg], f);
      const done = k => out(part(t, k, k + .22));
      const pop = k => 1 + .05 * Math.sin(Math.PI * part(t, k, k + .5));
      const tick = (id, k, px, py) => done(k) > .01 ? [ui('tick', px, py, 90, {id, s: done(k), shadow: 0, deep: 0, extra: 1})] : [];
      return [
        ui('lines', 0, 0, -30, {deep: 0, shadow: 0, loose: 1}),
        limb('torso', 14, 71, 10, .7), limb('head', -14, 257, 50, .7, {rz: mix(2.5, -2.5, part(t, .6, 1.5))}),
        limb('armL', -318, -34, 60, 1, {rz: -4 + 6 * Math.sin(Math.PI * part(t, 0, .5))}),
        limb('armR', 318, -34, 60, 1, {rz: 4 - 6 * Math.sin(Math.PI * part(t, 1.7, 2.4))}),
        ui('enquiry', -392, 200, 40, {s: pop(0)}), ui('reply', 0, -62, 40, {s: pop(.85)}), ui('approve', 392, 200, 40, {s: pop(1.85)}),
        ui('saved', 0, -372, 30, {s: pop(2.75)}),
        ...tick('t1', 1.25, 136, 22), ...tick('t2', 2.05, 508, 278), ...tick('t3', 2.9, 214, -308),
        ...(t > .02 && t < 2.98 ? [ui('token', x, y, 130, {extra: 1, s: Math.min(1, part(t, 0, .12) * 1.001, part(3 - t, 0, .12)), deep: 8})] : []),
      ];
    }, yaw: h => mix(8, -8, h), pitch: () => 3},
    // 4: four tools snap on around his core
    {panels: h => {
      const snap = k => 1 - out(part(h, .08 + k * .09, .34 + k * .09));
      const tool = (id, k, sx, sy) => {
        const o = snap(k);
        return ui(id, sx * (250 - (id === 'x') + o * 46), sy * (187 + o * 40), o * 120, {rz: sx * sy * o * 5, ry: -sx * o * 14});
      };
      const beat = Math.sin(Math.PI * part(h, .62, .9));
      return [tool('quote', 0, -1, 1), tool('jobs', 1, 1, 1), tool('client', 2, -1, -1), tool('board', 3, 1, -1), limb('torso', 4, 0, 78, 1.1 + beat * .05)];
    }, yaw: h => mix(-10, 8, h), pitch: () => 4},
    // 5: everything underneath: five layers close up and his boots land on them
    {panels: h => {
      const shut = 1 - out(part(h, .08, .5)), list = [];
      let top = 0;
      for (let i = 0; i < 5; i++) {
        const y = -392 + i * (SH + 7) + shut * i * 15, tone = i % 2 ? 'L' : 'D', shift = shut * (i % 2 ? 26 : -26), box = {deep: 0, flat: 1};
        list.push(
          pose('r' + i, 'ui', shift + SW / 2, y, 0, SD, SH, {pic: 'side' + tone, ry: 90, ...box}), pose('l' + i, 'ui', shift - SW / 2, y, 0, SD, SH, {pic: 'side' + tone, ry: -90, ...box}),
          pose('top' + i, 'ui', shift, y + SH / 2, 0, SW, SD, {pic: 'top' + tone, rx: -90, ...box}), ui('s' + i, shift, y, SD / 2, {shadow: 0, ...box}));
        top = y + SH / 2;
      }
      const lift = (1 - ease(part(h, .22, .6))) * 46;
      const [, , , lh] = PARTS.legs;
      return [...list, limb('legs', 0, top + lh * ART * 1.14 / 2 - 6 + lift, 10, 1.14, {contact: [0, top + 1, 20, 1 - lift / 70]})];
    }, yaw: h => mix(-14, 12, h), pitch: () => 14},
    // 6: whole again
    {panels: () => [pose('wave', 'wave', 0, 6, 0, 800 * ART, 1280 * ART, {pic: 'wave'})], floor: 1, yaw: h => mix(6, 0, h)},
  ];
  // parts that travel in one piece instead of breaking up, by change
  const KEEP = {1: ['head'], 2: ['head'], 3: ['torso']};

  /* ---------- WebGL ---------- */

  const program = (vs, fs) => {
    const p = gl.createProgram();
    for (const [type, src] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const s = gl.createShader(type);
      gl.shaderSource(s, '#version 300 es\nprecision highp float;\n' + src); gl.compileShader(s); gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p) || 'shader');
    const u = {}, n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const {name} = gl.getActiveUniform(p, i); u[name] = gl.getUniformLocation(p, name); }
    return {p, u};
  };
  const LIGHT = 'const vec3 L = vec3(-.36, .48, .8); const float REST = .8;';  // REST: how lit a panel facing the reader is

  // Panels and parts: a grid, so parts can bulge by their height map
  const FLAT_VS = `layout(location=0) in vec2 at;
    uniform mat4 view; uniform mat3 turn; uniform vec3 c, r, u, n; uniform vec4 uv, huv; uniform float relief; uniform sampler2D heights;
    out vec2 st; out vec2 q; out float lit;
    ${LIGHT}
    float tall(vec2 p) { return relief > 0. ? textureLod(heights, huv.xy + p * huv.zw, 0.).r : 0.; }
    void main() {
      vec2 p = vec2(at.x * .5 + .5, .5 - at.y * .5); q = at;
      st = uv.xy + p * uv.zw;
      float d = tall(p), e = .03;
      vec3 m = normalize(n * (length(r) + length(u)) * .06 - normalize(r) * (tall(p + vec2(e, 0.)) - tall(p - vec2(e, 0.))) * relief * .16
        + normalize(u) * (tall(p + vec2(0., e)) - tall(p - vec2(0., e))) * relief * .16);
      vec3 still = normalize(vec3(0., 0., 1.) + (m - n));
      lit = mix(1., max(0., dot(normalize(turn * m), L)) / max(.15, dot(still, L)), relief > 0. ? .55 : .35);
      gl_Position = view * vec4(c + r * at.x + u * at.y + n * d * relief, 1.);
    }`;
  const FLAT_FS = `in vec2 st; in vec2 q; in float lit; uniform sampler2D tex; uniform float alpha; uniform vec4 solid; uniform vec3 soft; out vec4 o;
    void main() {
      if (soft.z > 0.) {  // a soft shadow: rounded box, blurred
        vec2 d = abs(q) * soft.xy - soft.xy + soft.z * 2.;
        float k = length(max(d, 0.)) + min(max(d.x, d.y), 0.) - soft.z;
        float s = 1. - smoothstep(-soft.z, soft.z, k);
        o = vec4(0., 0., 0., s * alpha); return;
      }
      vec4 t = texture(tex, st);
      if (solid.a > 0.) t = vec4(solid.rgb * t.a, t.a); else t.rgb = min(t.rgb * lit, vec3(t.a));
      o = t * alpha;
    }`;

  // Chips: one instanced box per chip. All the movement is worked out here from a single number, t.
  const CHIP_VS = `layout(location=0) in vec3 at; layout(location=1) in vec3 face;
    layout(location=2) in vec4 a0; layout(location=3) in vec4 a1; layout(location=4) in vec4 a2; layout(location=5) in vec4 a3;
    layout(location=6) in vec4 b0; layout(location=7) in vec4 b1; layout(location=8) in vec4 b2; layout(location=9) in vec4 b3;
    layout(location=10) in vec4 tint;
    uniform mat4 view; uniform mat3 turn; uniform float t;
    out vec2 st; out vec3 nor; out vec3 col; out float busy; flat out float tex; flat out float front;
    const float PI = 3.14159265;
    vec3 spin(vec3 v, vec3 k, float a) { return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1. - cos(a)); }
    void main() {
      float ra = a1.w, rb = a2.w, rc = b1.w, delay = b2.w;
      float s = clamp(t * 1.85 - delay * .85, 0., 1.);
      float e = s * s * s * (s * (s * 6. - 15.) + 10.);
      busy = sin(PI * e);
      vec3 c = mix(a0.xyz, b0.xyz, e);
      // fly out and toward the reader, and once around the middle of the stage
      c.xy += normalize(c.xy + vec2(ra - .5, rb - .5) * 260.) * busy * (30. + 150. * rc);
      c.z += busy * (rb - .35) * 420.;
      float w = e * 2. * PI;
      c.xz = mat2(cos(w), sin(w), -sin(w), cos(w)) * c.xz;
      vec3 r = mix(a1.xyz, b1.xyz, e), u = mix(a2.xyz, b2.xyz, e), n = normalize(cross(r, u) + 1e-5);
      vec3 p = r * at.x + u * at.y;
      p *= 1. - .22 * busy;
      p += n * at.z * 5. * busy;
      vec3 axis = normalize(normalize(r) * (ra - .5) + normalize(u) * (rc - .3) + 1e-4);
      float turns = e * 2. * PI * (ra > .6 ? 2. : 1.);
      p = spin(p, axis, turns);
      vec3 fn = face.z != 0. ? n * face.z : normalize(r) * face.x + normalize(u) * face.y;
      nor = normalize(turn * spin(fn, axis, turns));
      front = face.z;
      vec2 k = vec2(at.x * .5 + .5, .5 - at.y * .5);
      bool next = e > .5;
      vec4 f = next ? b3 : a3; st = f.xy + k * f.zw; tex = next ? b0.w : a0.w;
      col = tint.rgb;
      gl_Position = view * vec4(c + p, 1.);
    }`;
  const CHIP_FS = `in vec2 st; in vec3 nor; in vec3 col; in float busy; flat in float tex; flat in float front;
    uniform sampler2D parts, ui, wave; out vec4 o;
    ${LIGHT}
    void main() {
      vec4 t = vec4(col, 1.);
      vec4 a = texture(parts, st), b = texture(ui, st), c = texture(wave, st);
      vec4 pic = tex < .5 ? a : tex < 1.5 ? b : c;
      if (front > .5) t = pic; else if (busy < .02) discard;
      if (t.a < .08) discard;
      float d = .42 + .72 * max(0., dot(nor, L));
      float s = pow(max(0., dot(nor, normalize(L + vec3(0., 0., 1.)))), 24.) * .5;
      float k = smoothstep(0., .25, busy);
      t.rgb = mix(t.rgb, t.rgb * d + s * t.a, k);
      o = vec4(min(t.rgb, vec3(t.a)), t.a);
    }`;

  let flat, chip, grid, box, art = {}, sheets = {}, rects = {}, pixels = {}, flights = [];
  const buffer = data => { const b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW); return b; };
  const texture = (unit, source) => {
    const t = gl.createTexture();
    gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    for (const k of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, k, gl.CLAMP_TO_EDGE);
    const sharp = gl.getExtension('EXT_texture_filter_anisotropic');
    if (sharp) gl.texParameterf(gl.TEXTURE_2D, sharp.TEXTURE_MAX_ANISOTROPY_EXT, 8);
  };
  const UNIT = {parts: 0, ui: 1, wave: 2, heights: 3};

  const drawSheet = () => {
    const limit = Math.min(4096, gl.getParameter(gl.MAX_TEXTURE_SIZE));
    const k = small.matches ? 1 : 1.75, W = Math.min(limit, small.matches ? 2048 : 3600);
    let x = 4, y = 4, shelf = 0;
    const spots = {};
    for (const [id, [w, h]] of Object.entries(DRAW).sort((a, b) => b[1][1] - a[1][1])) {
      const pw = Math.ceil(w * k), ph = Math.ceil(h * k);
      if (x + pw + 4 > W) { x = 4; y += shelf + 8; shelf = 0; }
      spots[id] = [x, y, pw, ph]; x += pw + 8; shelf = Math.max(shelf, ph);
    }
    const c = document.createElement('canvas'); c.width = W; c.height = y + shelf + 4;
    const g = c.getContext('2d');
    for (const [id, [px, py]] of Object.entries(spots)) {
      const [w, h, paint] = DRAW[id];
      g.save(); g.translate(px, py); g.scale(k, k); paint(g, w, h); g.restore();
      rects['ui:' + id] = [spots[id][0] / c.width, spots[id][1] / c.height, spots[id][2] / c.width, spots[id][3] / c.height];
    }
    return c;
  };
  const sample = source => {  // a small copy to read: which chips are empty, and what colour is each one
    const w = 256, h = Math.round(256 * source.height / source.width), c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(source, 0, 0, w, h);
    return {w, h, d: g.getImageData(0, 0, w, h).data};
  };

  const frame = p => {  // the panel's half-width and half-height directions, and its facing direction
    const [a, b, c] = [p.rx * rad, p.ry * rad, p.rz * rad];
    const [cx, sx, cy, sy, cz, sz] = [Math.cos(a), Math.sin(a), Math.cos(b), Math.sin(b), Math.cos(c), Math.sin(c)];
    const put = ([x, y, z]) => { const y1 = y * cx - z * sx, z1 = y * sx + z * cx; return [x * cy + z1 * sy, y1, -x * sy + z1 * cy]; };
    return {r: put([cz, sz, 0]), u: put([-sz, cz, 0]), n: put([0, 0, 1])};
  };
  const rectOf = p => rects[p.tex + ':' + p.pic];

  const cut = (list, size) => {
    const chips = [];
    for (const p of list) {
      if (p.extra || p.loose || p.ghost) continue;
      const {r, u} = frame(p), uv = rectOf(p), pix = pixels[p.tex];
      const cols = Math.max(1, Math.round(p.w / size)), rows = Math.max(1, Math.round(p.h / size));
      for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
        const q = [uv[0] + uv[2] * i / cols, uv[1] + uv[3] * j / rows, uv[2] / cols, uv[3] / rows];
        let n = 0, seen = 0, rgb = [0, 0, 0];
        const x0 = Math.floor(q[0] * pix.w), x1 = Math.max(x0 + 1, Math.ceil((q[0] + q[2]) * pix.w)), y0 = Math.floor(q[1] * pix.h), y1 = Math.max(y0 + 1, Math.ceil((q[1] + q[3]) * pix.h));
        for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
          const o = (y * pix.w + x) * 4, a = pix.d[o + 3] || 0; n++;
          if (a > 12) { seen++; for (let k = 0; k < 3; k++) rgb[k] += pix.d[o + k] / 255; }
        }
        if (!seen) continue;
        const fx = ((i + .5) / cols - .5) * p.w, fy = (.5 - (j + .5) / rows) * p.h;
        chips.push({c: [0, 1, 2].map(k => [p.x, p.y, p.z][k] + r[k] * fx + u[k] * fy), r: r.map(v => v * p.w / cols / 2), u: u.map(v => v * p.h / rows / 2),
          uv: q, tex: UNIT[p.tex], rgb: rgb.map(v => v / seen)});
      }
    }
    return chips;
  };
  let seed = 7;
  const random = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const flight = k => {  // everything the change from scene k to k + 1 needs
    const size = small.matches ? 34 : 26, keep = KEEP[k] || [];
    const order = l => l.map(c => [c, c.c[0] + c.c[1] * .5 + random() * 240]).sort((a, b) => a[1] - b[1]).map(v => v[0]);
    const from = order(cut(SCENES[k].panels(1).filter(p => !keep.includes(p.id)), size)), to = order(cut(SCENES[k + 1].panels(0).filter(p => !keep.includes(p.id)), size));
    const n = Math.max(from.length, to.length), data = new Float32Array(n * 36);
    for (let i = 0; i < n; i++) {
      const a = from[Math.floor(i * from.length / n)], b = to[Math.floor(i * to.length / n)];
      const delay = clamp(.62 * (b.c[1] + 450) / 900 + .38 * random());
      data.set([...a.c, a.tex, ...a.r, random(), ...a.u, random(), ...a.uv, ...b.c, b.tex, ...b.r, random(), ...b.u, delay, ...b.uv, ...a.rgb, 1], i * 36);
    }
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, box);
    for (const i of [0, 1]) { gl.enableVertexAttribArray(i); gl.vertexAttribPointer(i, 3, gl.FLOAT, false, 24, i * 12); }
    buffer(data);
    for (let i = 0; i < 9; i++) { gl.enableVertexAttribArray(2 + i); gl.vertexAttribPointer(2 + i, 4, gl.FLOAT, false, 144, i * 16); gl.vertexAttribDivisor(2 + i, 1); }
    gl.bindVertexArray(null);
    return {vao, n};
  };

  const GRID = 30;
  const setup = () => {
    flat = program(FLAT_VS, FLAT_FS); chip = program(CHIP_VS, CHIP_FS);
    const strip = [];
    for (let j = 0; j < GRID; j++) for (let i = 0; i < GRID; i++) {
      const [x, y, s] = [i / GRID * 2 - 1, j / GRID * 2 - 1, 2 / GRID];
      strip.push(x, y, x + s, y, x, y + s, x + s, y, x + s, y + s, x, y + s);
    }
    grid = gl.createVertexArray(); gl.bindVertexArray(grid); buffer(new Float32Array(strip));
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.bindVertexArray(null);
    const cube = [];
    for (const [n, r, u] of [[[0, 0, 1], [1, 0, 0], [0, 1, 0]], [[0, 0, -1], [-1, 0, 0], [0, 1, 0]], [[1, 0, 0], [0, 0, -1], [0, 1, 0]], [[-1, 0, 0], [0, 0, 1], [0, 1, 0]], [[0, 1, 0], [1, 0, 0], [0, 0, -1]], [[0, -1, 0], [1, 0, 0], [0, 0, 1]]])
      for (const [a, b] of [[-1, -1], [1, -1], [-1, 1], [1, -1], [1, 1], [-1, 1]]) cube.push(...n.map((v, k) => v + r[k] * a + u[k] * b), ...n);
    box = buffer(new Float32Array(cube));
    const drawn = drawSheet();
    texture(UNIT.parts, art.parts); texture(UNIT.ui, drawn); texture(UNIT.wave, art.wave); texture(UNIT.heights, art.heights);
    pixels = {parts: sample(art.parts), ui: sample(drawn), wave: sample(art.wave)};
    for (const [id, [x, y, w, h]] of Object.entries(PARTS)) rects['parts:' + id] = [x / SHEET[0], y / SHEET[1], w / SHEET[0], h / SHEET[1]];
    rects['wave:wave'] = [0, 0, 1, 1];
    for (let k = 1; k < SCENES.length - 1; k++) flights[k] = flight(k);  // 0 to 1 is the pull-apart: whole parts, no chips
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  };

  /* ---------- Camera ---------- */

  const EYE = 2700;
  let view = {w: 0, h: 0, k: 1, cx: 0, cy: 0}, matrix = new Float32Array(16), turn = new Float32Array(9);
  const aim = (yaw, pitch) => {
    const [cy, sy, cp, sp] = [Math.cos(yaw * rad), Math.sin(yaw * rad), Math.cos(pitch * rad), Math.sin(pitch * rad)];
    const m = [[cy, 0, sy], [sp * sy, cp, -sp * cy], [-cp * sy, sp, cp * cy]];  // rows: turn left or right, then tip toward the reader
    for (let c = 0; c < 3; c++) for (let r = 0; r < 3; r++) turn[c * 3 + r] = m[r][c];
    const [sx, sY] = [2 * view.k / view.w, 2 * view.k / view.h], [ox, oy] = [view.cx / view.w * 2 - 1, 1 - view.cy / view.h * 2];
    const near = 900, far = 5200, A = (far + near) / (far - near), B = -2 * far * near / (far - near);
    // clip.w = 1 - z / EYE; z in front is nearer
    for (let c = 0; c < 4; c++) {
      const [x, y, z, one] = c < 3 ? [m[0][c], m[1][c], m[2][c], 0] : [0, 0, 0, 1], w = one - z / EYE, d = one * EYE - z;
      matrix.set([x * sx + ox * w, y * sY + oy * w, (A * d + B * one) / EYE, w], c * 4);
    }
  };
  const project = ([x, y, z]) => {
    const m = matrix, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w + 1) / 2 * view.w, (1 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w) / 2 * view.h];
  };
  const resize = () => {
    const b = stage.getBoundingClientRect(), w = b.width, h = b.height;
    const ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(4.2e6 / (w * h)));
    if (canvas.width !== Math.round(w * ratio) || canvas.height !== Math.round(h * ratio)) { canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio); }
    const phone = small.matches, left = phone ? 0 : w * .4, room = phone ? w : Math.min(w * .58, w * .5 + 120);
    view = {w, h, k: Math.min(room / 1120, h / (phone ? 1010 : 1040)), cx: phone ? w / 2 : left + room / 2, cy: h / 2};
    measure();
  };

  /* ---------- Drawing ---------- */

  const solid = {light: [.64, .66, .69], dark: [.05, .052, .06]};
  const darkPics = new Set(['bookings', 'reply', 'saved', 'jobs', 'client', 'phone']);
  let gloom = .5;
  const drawFlat = (p, fade = 1) => {
    const {r, u, n} = frame(p), {u: U} = flat, a = p.a * fade;
    if (p.flat && project([p.x + n[0], p.y + n[1], p.z + n[2]]) && facing(p, n) <= 0) return;
    const set = (c, scale = 1, grow = 0) => {
      gl.uniform3fv(U.c, c); gl.uniform3fv(U.r, r.map(v => v * (p.w * scale / 2 + grow))); gl.uniform3fv(U.u, u.map(v => v * (p.h * scale / 2 + grow))); gl.uniform3fv(U.n, n);
    };
    const quad = () => gl.drawArrays(gl.TRIANGLES, 0, GRID * GRID * 6);
    gl.uniform1f(U.relief, 0);
    if (p.contact) {
      const [x, y, z, s] = p.contact;
      shadow([x - 122, y, z], [150, 0, 0], [0, 0, -72], 30, s * .7 * fade); shadow([x + 150, y, z], [140, 0, 0], [0, 0, -72], 30, s * .7 * fade);
      gl.uniform1f(U.relief, 0);
    }
    if (p.shadow) {
      const blur = 26 + p.z * .16;
      set([p.x + 8, p.y - 16 - p.z * .12, p.z - 14], 1, blur);
      gl.uniform3f(U.soft, p.w / 2 + blur, p.h / 2 + blur, blur); gl.uniform1f(U.alpha, p.shadow * gloom * a); quad(); gl.uniform3f(U.soft, 0, 0, 0);
    }
    gl.uniform4fv(U.uv, rectOf(p)); gl.uniform1i(U.tex, UNIT[p.tex]); gl.uniform1f(U.alpha, a);
    if (p.deep) {  // thickness: the same outline, stacked behind
      gl.uniform4f(U.solid, ...(darkPics.has(p.pic) ? solid.dark : solid.light), 1);
      for (let d = p.deep; d > 0; d -= 2) { set([p.x - n[0] * d, p.y - n[1] * d, p.z - n[2] * d]); quad(); }
      gl.uniform4f(U.solid, 0, 0, 0, 0);
    }
    if (p.relief) { const [x, y, w, h] = rectOf(p); gl.uniform4f(U.huv, x, y, w, h); gl.uniform1f(U.relief, p.relief); }
    set([p.x, p.y, p.z]); quad();
  };
  const facing = (p, n) => {  // is this side of a box turned to the reader?
    const z = turn[2] * n[0] + turn[5] * n[1] + turn[8] * n[2];
    const x = turn[0] * n[0] + turn[3] * n[1] + turn[6] * n[2], y = turn[1] * n[0] + turn[4] * n[1] + turn[7] * n[2];
    const q = [0, 1, 2].map(i => turn[i] * p.x + turn[3 + i] * p.y + turn[6 + i] * p.z);
    return x * -q[0] + y * -q[1] + z * (EYE - q[2]);
  };
  const shadow = (c, r, u, blur, alpha) => {
    const U = flat.u, size = v => Math.hypot(...v);
    gl.uniform1f(U.relief, 0);
    gl.uniform3fv(U.c, c); gl.uniform3fv(U.r, r); gl.uniform3fv(U.u, u); gl.uniform3f(U.n, 0, 0, 1);
    gl.uniform3f(U.soft, size(r), size(u), blur); gl.uniform1f(U.alpha, alpha * gloom); gl.drawArrays(gl.TRIANGLES, 0, GRID * GRID * 6);
    gl.uniform3f(U.soft, 0, 0, 0);
  };
  const blendPose = (a, b, t) => {
    const p = {...a};
    for (const k of ['x', 'y', 'z', 'w', 'h', 'rz', 'relief']) p[k] = mix(a[k] || 0, b[k] || 0, t);
    p.z += Math.sin(Math.PI * t) * 260;
    return p;
  };

  const pointer = {x: 0, y: 0, tx: 0, ty: 0};
  const draw = v => {
    const last = SCENES.length - 1, k = Math.min(last, Math.floor(v / 2)), hold = v - k * 2 <= 1 || k === last, h = clamp(v - k * 2), t = hold ? 0 : clamp(v - k * 2 - 1);
    const A = SCENES[k], B = SCENES[Math.min(last, k + 1)], e = ease(t), get = (s, n, x) => s[n] ? s[n](x) : 0;
    aim(mix(get(A, 'yaw', h), get(B, 'yaw', 0), e) + pointer.x * 7, mix(get(A, 'pitch', h), get(B, 'pitch', 0), e) + pointer.y * 4);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const begin = () => {
      gl.useProgram(flat.p); gl.bindVertexArray(grid); gl.uniformMatrix4fv(flat.u.view, false, matrix); gl.uniformMatrix3fv(flat.u.turn, false, turn);
      gl.uniform1i(flat.u.heights, UNIT.heights); gl.uniform3f(flat.u.soft, 0, 0, 0); gl.uniform4f(flat.u.solid, 0, 0, 0, 0);
    };
    begin(); gl.disable(gl.DEPTH_TEST);
    const ground = mix(A.floor || 0, B.floor || 0, e);
    if (ground > .01) shadow([4, -434, 0], [290, 0, 0], [0, 34, -120], 50, ground * .8);
    if (hold) { for (const p of A.panels(h)) if (!p.ghost) drawFlat(p); return k; }
    if (k === 0) { for (const p of skunkie(t)) drawFlat(p); return t < .5 ? 0 : 1; }
    // mid-change: loose things fade, chips fly, kept parts travel whole
    const from = A.panels(1), to = B.panels(0), keep = KEEP[k] || [];
    for (const p of from) if (p.extra || p.loose) drawFlat(p, 1 - part(t, 0, .18));
    for (const p of to) if (p.extra || p.loose) drawFlat(p, part(t, .82, 1));
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    gl.useProgram(chip.p); gl.uniformMatrix4fv(chip.u.view, false, matrix); gl.uniformMatrix3fv(chip.u.turn, false, turn); gl.uniform1f(chip.u.t, t);
    for (const n of ['parts', 'ui', 'wave']) gl.uniform1i(chip.u[n], UNIT[n]);
    gl.bindVertexArray(flights[k].vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, flights[k].n);
    if (keep.length) {
      begin(); gl.depthMask(false);
      for (const id of keep) drawFlat(blendPose(from.find(p => p.id === id), to.find(p => p.id === id), ease(part(t, .08, .92))));
      gl.depthMask(true);
    }
    gl.disable(gl.DEPTH_TEST);
    return t < .5 ? k : k + 1;
  };

  // Name tags with a line to the part they belong to
  const placeTags = v => {
    for (const tag of tags) {
      const at = Number(tag.dataset.scene) * 2, show = at === 2 ? part(v, 1.75, 2) * (1 - part(v, 2.95, 3.15)) : part(v, at - .12, at + .05);
      tag.style.visibility = show > .05 ? 'visible' : 'hidden';
      if (show <= .05) continue;
      const phone = small.matches, [ax, ay, az] = tag.dataset.at.split(',').map(Number), [lx, ly] = (phone && tag.dataset.small || tag.dataset.to).split(',').map(Number);
      const a = project([ax, ay, az]), b = [clamp(view.cx + lx * view.k, 8, view.w - tag.offsetWidth - 8), view.cy - ly * view.k], dx = a[0] - b[0], dy = a[1] - b[1];
      tag.style.opacity = show;
      tag.style.transform = `translate(${b[0].toFixed(1)}px,${b[1].toFixed(1)}px)`;
      const line = tag.firstElementChild, start = lx > 0 ? -10 : tag.offsetWidth + 10;
      line.style.width = (Math.hypot(dx - start, dy) * show).toFixed(1) + 'px';
      line.style.transform = `translateX(${start}px) rotate(${Math.atan2(dy, dx - start).toFixed(4)}rad)`;
    }
  };

  /* ---------- Scroll ---------- */

  let marks = [], story = 0, goal = 0, moved = 0, last = 0, running = false, ready = false, current = -1;
  const measure = () => {
    const tall = innerHeight, tops = steps.map(s => s.getBoundingClientRect().top + scrollY);
    // a section's words stop at this line; they leave again when the next section is a word-height away
    const line = parseFloat(getComputedStyle(steps[1].firstElementChild).top), room = tall - line;
    marks = [];  // [scroll position, story position]
    tops.forEach((top, i) => {
      const first = i === 0, end = i === tops.length - 1;
      marks.push([first ? 0 : top - line - room * .08, i * 2]);
      if (!end) marks.push([first ? tall * .03 : tops[i + 1] - line - room * .95, i * 2 + 1]);
    });
    const bottom = document.documentElement.scrollHeight - tall;
    marks.push([Math.max(marks.at(-1)[0] + 1, Math.min(bottom, marks.at(-1)[0] + tall * .5)), tops.length * 2 - 1]);
  };
  const where = y => {
    for (let i = 1; i < marks.length; i++) if (y < marks[i][0]) return mix(marks[i - 1][1], marks[i][1], clamp((y - marks[i - 1][0]) / Math.max(1, marks[i][0] - marks[i - 1][0])));
    return marks.at(-1)[1];
  };
  const mark = k => {
    if (k === current) return;
    current = k;
    page.dataset.scene = k;
    trail.forEach(a => {
      const s = Number(a.dataset.step);
      a.classList.toggle('is-on', s === k); a.classList.toggle('is-done', s < k);
      if (s === k) a.setAttribute('aria-current', 'step'); else a.removeAttribute('aria-current');
    });
  };
  const tick = now => {
    const dt = clamp((now - last) / 1000, .001, .05); last = now;
    let target = goal, pace = 9;
    const within = goal % 2 - 1, change = Math.floor(goal / 2);
    if (within > 0 && change > 0 && now - moved > 160) { target = change * 2 + (within < .42 ? 1 : 2); pace = 4.2; }  // stopped mid-change: finish it
    const step = (target - story) * (1 - Math.exp(-dt * pace)), most = dt * 4.5;
    story += clamp(step, -most, most);
    if (Math.abs(target - story) < .0008) story = target;
    pointer.x += (pointer.tx - pointer.x) * (1 - Math.exp(-dt * 5)); pointer.y += (pointer.ty - pointer.y) * (1 - Math.exp(-dt * 5));
    mark(draw(story)); placeTags(story);
    const still = story === target && Math.abs(pointer.tx - pointer.x) + Math.abs(pointer.ty - pointer.y) < .002;
    if (!still || now - moved < 220) requestAnimationFrame(tick); else running = false;
  };
  const wake = () => { if (ready && !running) { running = true; last = performance.now(); requestAnimationFrame(tick); } };
  const onScroll = () => {
    goal = where(scrollY); moved = performance.now();
    const b = steps[0].parentElement.getBoundingClientRect();
    page.style.setProperty('--xp-p', clamp((goal - 2) / (steps.length * 2 - 4)).toFixed(3));
    page.classList.toggle('has-trail', goal > 1.6 && b.bottom > innerHeight * .9);
    steps.forEach((s, i) => { s.firstElementChild.style.opacity = small.matches && i && i < steps.length - 1 ? clamp((s.getBoundingClientRect().bottom - innerHeight * .78) / (innerHeight * .16)) : ''; });
    wake();
  };
  const onTheme = () => { gloom = document.documentElement.dataset.theme === 'light' ? .42 : .8; wake(); };

  const load = (key, src) => new Promise((yes, no) => { const i = new Image(); i.onload = () => { art[key] = i; yes(); }; i.onerror = no; i.src = src; });
  const giveUp = () => page.classList.remove('is-live', 'is-ready');
  const open = () => { setup(); ready = true; resize(); onTheme(); onScroll(); story = goal; page.classList.add('is-ready'); };
  const {parts, heights, wave} = canvas.dataset;
  Promise.all([load('parts', parts), load('heights', heights), load('wave', wave), ...['600', '450'].map(w => document.fonts.load(w + ' 30px Geist'))]).then(() => {
    open();
    addEventListener('scroll', onScroll, {passive: true});
    new ResizeObserver(() => { resize(); onScroll(); }).observe(stage);
    small.addEventListener('change', () => { open(); });
    new MutationObserver(onTheme).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']});
    if (matchMedia('(pointer: fine)').matches) addEventListener('pointermove', e => { pointer.tx = e.clientX / innerWidth * 2 - 1; pointer.ty = e.clientY / innerHeight * 2 - 1; wake(); }, {passive: true});
    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); ready = false; });
    canvas.addEventListener('webglcontextrestored', open);
  }).catch(giveUp);
})();
