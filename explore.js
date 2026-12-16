// Explore Skunkworks: as the page scrolls, Skunkie lights up and transforms into each service, then back into himself.
// He is always shown whole. Plain WebGL 2, no libraries (the CSP allows same-origin scripts only).
//
// How it works
// - The page scrolls normally. Scroll position is turned into one number, the "story position":
//   even steps are holds (a scene at rest), odd steps are the changes between scenes.
// - A scene is a list of panels: a picture, a place in 3D and a size. For a change, every panel is cut into chips.
//   The old scene lights up until only a glowing shape is left, the chips flow into the new shape, and the light fades.
// - If the reader stops mid-change, the change finishes by itself. The page is never scrolled for them.
// Artwork: the poses in assets/skunkie. Without WebGL 2, or with reduced motion, the page shows the still pictures
// already in the HTML instead.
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
  const small = matchMedia('(max-width:800px)');

  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const mix = (a, b, t) => a + (b - a) * t;
  const ease = t => t * t * t * (t * (t * 6 - 15) + 10);
  const out = t => 1 - (1 - t) ** 3;
  const part = (t, a, b) => clamp((t - a) / (b - a));
  const rad = Math.PI / 180;

  /* ---------- The pictures ---------- */

  // His poses, side by side in one sheet. Each drawing is 800 x 1280 (phones load the half-size files).
  // The number makes his head the same size in every pose, so he never seems to grow or shrink.
  const POSES = {wave: 1, gears: 1.2, laptop: 1.14, toolbox: 1.09, clipboard: 1.09};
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
  const row = (name, title, sub, tone) => (c, w, h) => {
    tone(c, w, h, 24);
    icon(c, name, 30, h / 2 - 30, 60, tone === light ? DEEP : BLUE);
    word(c, title, 116, h / 2 - 4, 33, tone === light ? INK : WHITE);
    word(c, sub, 116, h / 2 + 32, 23, tone === light ? '#54575d' : '#a9adb5', 450);
  };
  const module = (title, tone, right, below, body) => (c, w, h) => {  // keeps clear of the corner that the core covers
    tone(c, w, h, 26);
    const ink = tone === light ? INK : WHITE;
    c.save(); c.translate(right ? 94 : 30, below ? 26 : 0);
    word(c, title, 0, 56, 36, ink);
    body(c, w - (right ? 124 : 60), ink, tone === light ? '#c9cdd2' : '#3d4148', tone === light ? DEEP : BLUE);
    c.restore();
  };
  const slab = (name, title, tone) => (c, w, h) => {
    tone(c, w, h, 3);
    icon(c, name, 26, h / 2 - 17, 34, tone === light ? DEEP : BLUE);
    word(c, title, 78, h / 2 + 10, 30, tone === light ? INK : WHITE);
    c.fillStyle = BLUE; round(c, w - 92, h / 2 - 5, 62, 10, 5); c.fill();
  };
  const photo = (c, x, y, w, h, ...to) => { const k = art.wave.width / 800; c.drawImage(art.wave, x * k, y * k, w * k, h * k, ...to); };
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
    portrait: [360, 380, c => photo(c, 40, 10, 720, 760, 0, 0, 360, 380)],  // waving, cut off at the foot of the photo
    shop: [256, 136, card('bag', 'Online shop', 'Sell day and night')],
    bookings: [256, 136, card('date', 'Bookings', 'Into your calendar', dark)],
    google: [256, 136, card('pin', 'Google listing', 'Found on the map')],
    phone: [200, 400, (c, w, h) => {
      plate(c, w, h, 34, DARK, '#4a4e56');
      round(c, 11, 11, w - 22, h - 22, 25); c.fillStyle = '#f7f8f9'; c.fill();
      round(c, w / 2 - 28, 20, 56, 9, 5); c.fillStyle = DARK; c.fill();
      word(c, 'Easy to find.', 26, 78, 23); word(c, 'Easy to book.', 26, 105, 23);
      round(c, 26, 126, w - 52, 106, 14); c.fillStyle = '#8fd8f3'; c.fill();
      photo(c, 30, 10, 740, 530, 33, 134, 137, 98);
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
    enquiry: [440, 172, row('mail', 'New enquiry', 'From your website', light)],
    reply: [440, 172, row('pen', 'Reply drafted', 'AI writes a first version', dark)],
    approve: [440, 172, row('person', 'You approve it', 'You press send', light)],
    saved: [440, 172, row('file', 'Records updated', 'No typing it in twice', dark)],
    token: [84, 84, (c, w, h) => { plate(c, w, h, 24, BLUE, '#a5e6fd'); icon(c, 'mail', 19, 19, 46, '#04202c'); }],
    tick: [54, 54, (c, w, h) => { plate(c, w, h, 27, BLUE, '#a5e6fd'); icon(c, 'tick', 12, 12, 30, '#04202c'); }],
    quote: [MW, MH, module('Quote tool', light, 0, 0, (c, w, ink, line, hue) => {
      ['Labour', 'Materials', 'Travel'].forEach((t, i) => {
        word(c, t, 0, 108 + i * 48, 25, ink, 450);
        stroke(c, line, 8, `M${150} ${100 + i * 48}H${150 + [160, 100, 60][i]}`);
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
        round(c, i * 64, 232 - v, 44, v, 9); c.fillStyle = i === 3 ? hue : line; c.fill();
        word(c, t, i * 64 + 22, 264, 22, '#54575d', 500, 'center');
      });
    })],
    core: [196, 196, (c, w) => {  // the ring from his chest
      const ring = (k, fill) => { c.beginPath(); c.arc(w / 2, w / 2, w * k, 0, 7); c.fillStyle = fill; c.fill(); };
      ring(.495, '#4a4e56'); ring(.48, DARK); ring(.36, BLUE); ring(.285, '#0f1012'); ring(.2, '#1d2c34');
    }],
    screen: [430, 276, (c, w, h) => {
      plate(c, w, h, 18, DARK, '#4a4e56');
      round(c, 14, 14, w - 28, h - 28, 8); c.fillStyle = '#f7f8f9'; c.fill();
      c.beginPath(); c.arc(w / 2, 104, 42, 0, 7); c.fillStyle = BLUE; c.fill(); icon(c, 'tick', w / 2 - 27, 77, 54, '#04202c');
      word(c, 'Everything running', w / 2, 196, 31, INK, 600, 'center');
      word(c, 'Looked after in the background', w / 2, 228, 20, '#54575d', 450, 'center');
    }],
    keys: [450, 230, (c, w, h) => {
      plate(c, w, h, 16, '#c6cad0', '#e4e6e9'); c.fillStyle = '#2b2e34';
      for (let j = 0; j < 4; j++) for (let i = 0; i < 11; i++) { round(c, 26 + i * 36.500, 22 + j * 28, 31, 22, 4); c.fill(); }
      round(c, w / 2 - 75, 148, 150, 66, 8); c.fillStyle = '#b3b8bf'; c.fill();
    }],
    lip: [450, 14, (c, w, h) => { c.fillStyle = '#a2a7ae'; c.fillRect(0, 0, w, h); }],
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
  // The enquiry's trip from card to card (curves in stage units)
  const ROUTE = [
    [[5, 330], [150, 330], [215, 310], [215, 201]],
    [[-5, 115], [-150, 115], [-215, 95], [-215, -14]],
    [[5, -100], [150, -100], [215, -120], [215, -229]],
  ];

  /* ---------- The scenes ---------- */

  const pose = (id, tex, x, y, z, w, h, more) => ({id, tex, x, y, z, w, h, rx: 0, ry: 0, rz: 0, a: 1, ...more});
  const ui = (id, x, y, z, more = {}) => {
    const [w, h] = DRAW[id], s = more.s || 1;
    return pose(id, 'ui', x, y, z, w * s, h * s, {pic: id, deep: 12, shadow: .5, ...more});
  };
  const skunkie = (name, s = POSES[name]) => pose(name, 'skunkie', 0, -437 + 616 * ART * s, 0, 800 * ART * s, 1280 * ART * s, {pic: name, relief: 60 * s});
  const along = ([a, b, c, d], t) => [0, 1].map(i => {
    const u = 1 - t;
    return u * u * u * a[i] + 3 * u * u * t * b[i] + 3 * u * t * t * c[i] + t * t * t * d[i];
  });

  const SCENES = [
    {panels: () => [skunkie('wave')], floor: 1, yaw: h => mix(-5, 3, h)},
    // a website, which then fits a phone
    {panels: h => {
      const p = ease(part(h, .2, .75));
      return [
        ...(p < .5 ? [ui('phone', mix(250, 425, p), mix(-60, -150, p), mix(-70, 150, p), {ry: Math.sin(p * Math.PI) * 24})] : []),
        ui('window', -55, 55, 0),
        ui('photo', 180, 95, 40),
        ui('portrait', 180, 120, 46, {deep: 0, shadow: 0}),
        ui('button', -344, -100, 34),
        ui('shop', -352, -240, 62), ui('bookings', -78, -240, 62), ui('google', 196, -240, 62),
        ...(p >= .5 ? [ui('phone', mix(250, 425, p), mix(-60, -150, p), mix(-70, 150, p), {ry: Math.sin(p * Math.PI) * 24})] : []),
      ];
    }, yaw: h => mix(15, -9, ease(h)), pitch: () => 4},
    {panels: () => [skunkie('gears')], floor: 1, yaw: h => mix(5, -5, h)},
    // automation: an enquiry goes from card to card
    {panels: h => {
      const t = part(h, .06, .9) * 3, leg = Math.min(2, Math.floor(t)), f = ease(part(t - leg, .16, .9));
      const [x, y] = along(ROUTE[leg], f);
      const done = k => out(part(t, k, k + .22));
      const pop = k => 1 + .05 * Math.sin(Math.PI * part(t, k, k + .5));
      const tick = (id, k, px, py) => done(k) > .01 ? [ui('tick', px, py, 90, {id, s: done(k), shadow: 0, deep: 0, extra: 1})] : [];
      return [
        ui('lines', 0, 0, -30, {deep: 0, shadow: 0, loose: 1}),
        ui('enquiry', -215, 330, 40, {s: pop(0)}), ui('reply', 215, 115, 40, {s: pop(.85)}), ui('approve', -215, -100, 40, {s: pop(1.85)}), ui('saved', 215, -315, 40, {s: pop(2.75)}),
        ...tick('t0', .2, -8, 404), ...tick('t1', 1.2, 422, 189), ...tick('t2', 2.2, -8, -26), ...tick('t3', 2.9, 422, -241),
        ...(t > .02 && t < 2.98 ? [ui('token', x, y, 130, {extra: 1, s: Math.min(1, part(t - leg, 0, .14), part(leg + 1 - t, 0, .1)), deep: 8})] : []),
      ];
    }, yaw: h => mix(12, -10, h), pitch: () => 3},
    {panels: () => [skunkie('laptop')], floor: 1, yaw: h => mix(5, -5, h)},
    // custom software: four tools snap on around the core
    {panels: h => {
      const snap = k => 1 - out(part(h, .08 + k * .09, .34 + k * .09));
      const tool = (id, k, sx, sy) => {
        const o = snap(k);
        return ui(id, sx * (228 + o * 60), sy * (173 + o * 48), o * 120, {rz: sx * sy * o * 5, ry: -sx * o * 14});
      };
      return [tool('quote', 0, -1, 1), tool('jobs', 1, 1, 1), tool('client', 2, -1, -1), tool('board', 3, 1, -1), ui('core', 0, 0, 78, {s: 1 + .1 * Math.sin(Math.PI * part(h, .6, .88)), shadow: 0})];
    }, yaw: h => mix(-10, 8, h), pitch: () => 4},
    {panels: () => [skunkie('toolbox')], floor: 1, yaw: h => mix(5, -5, h)},
    // managed IT: five layers close up under the work that sits on them
    {panels: h => {
      const shut = 1 - out(part(h, .08, .5)), list = [], box = {deep: 0, flat: 1, shadow: 0};
      let top = 0;
      for (let i = 0; i < 5; i++) {
        const y = -330 + i * (SH + 7) + shut * i * 15, tone = i % 2 ? 'L' : 'D', shift = shut * (i % 2 ? 26 : -26);
        list.push(
          pose('r' + i, 'ui', shift + SW / 2, y, 0, SD, SH, {pic: 'side' + tone, ry: 90, ...box}), pose('l' + i, 'ui', shift - SW / 2, y, 0, SD, SH, {pic: 'side' + tone, ry: -90, ...box}),
          pose('top' + i, 'ui', shift, y + SH / 2, 0, SW, SD, {pic: 'top' + tone, rx: -90, ...box}), ui('s' + i, shift, y, SD / 2, box));
        top = y + SH / 2;
      }
      const lift = (1 - ease(part(h, .22, .6))) * 50, y = top + lift;
      return [...list,
        ui('screen', 0, y + 150, -70, {rx: -7, deep: 8, shadow: 0, contact: [0, top + 1, 34, 290, 150, 1 - lift / 75]}),
        ui('keys', 0, y + 14, 30, {rx: -90, ...box}), ui('lip', 0, y + 7, 145, box)];
    }, yaw: h => mix(-14, 12, h), pitch: () => 14},
    {panels: () => [skunkie('clipboard')], floor: 1, yaw: h => mix(6, 0, h)},
  ];
  // which scene belongs to each section of the page. The scenes in between (Skunkie, with the right tool) play as the words change.
  const STOPS = [0, 1, 3, 5, 7, 8];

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

  // Panels and poses: a grid, so Skunkie can bulge by his height map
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
  const FLAT_FS = `in vec2 st; in vec2 q; in float lit; uniform sampler2D tex; uniform float alpha; uniform vec4 solid; uniform vec3 soft; uniform vec4 aura; out vec4 o;
    void main() {
      if (soft.z > 0.) {  // a soft shadow: rounded box, blurred
        vec2 d = abs(q) * soft.xy - soft.xy + soft.z * 2.;
        float k = length(max(d, 0.)) + min(max(d.x, d.y), 0.) - soft.z;
        float s = 1. - smoothstep(-soft.z, soft.z, k);
        o = aura * s * s * alpha; return;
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
    out vec2 st; out vec3 nor; out vec3 col; out float busy; out float glow; flat out float tex; flat out float front;
    const float PI = 3.14159265;
    vec3 spin(vec3 v, vec3 k, float a) { return v * cos(a) + cross(k, v) * sin(a) + k * dot(k, v) * (1. - cos(a)); }
    void main() {
      float ra = a1.w, rb = a2.w, rc = b1.w, delay = b2.w;
      // light climbs the old shape, then the chips move, then light leaves the new one
      glow = smoothstep(0., .1, t - .1 * (a0.y / 900. + .5)) * (1. - smoothstep(.8, .9, t - .1 * (b0.y / 900. + .5)));
      float s = clamp((t - .19) / .63 * 1.7 - delay * .7, 0., 1.);
      float e = s * s * s * (s * (s * 6. - 15.) + 10.);
      busy = sin(PI * e);
      vec3 c = mix(a0.xyz, b0.xyz, e);
      // fly out and toward the reader, and once around the middle of the stage
      c.xy += normalize(c.xy + vec2(ra - .5, rb - .5) * 260.) * busy * (20. + 110. * rc);
      c.z += busy * (rb - .4) * 320.;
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
  const CHIP_FS = `in vec2 st; in vec3 nor; in vec3 col; in float busy; in float glow; flat in float tex; flat in float front;
    uniform sampler2D skunkie, ui; out vec4 o;
    ${LIGHT}
    void main() {
      vec4 t = vec4(col, 1.);
      vec4 a = texture(skunkie, st), b = texture(ui, st);
      vec4 pic = tex < .5 ? a : b;
      if (front > .5) t = pic; else if (busy < .02) discard;
      if (t.a < .08) discard;
      float d = .42 + .72 * max(0., dot(nor, L));
      float s = pow(max(0., dot(nor, normalize(L + vec3(0., 0., 1.)))), 24.) * .5;
      float k = smoothstep(0., .25, busy);
      t.rgb = mix(t.rgb, t.rgb * d + s * t.a, k);
      // lit up, but with his features still just visible, like a hologram
      float shine = mix(.12 + .8 * dot(t.rgb, vec3(.3, .5, .2)) / max(t.a, .1), clamp(abs(nor.z) * .75 + s, 0., 1.), k);
      t.rgb = mix(t.rgb, mix(vec3(.05, .62, .9), vec3(.72, .94, 1.), shine) * t.a, glow);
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
  const UNIT = {skunkie: 0, ui: 1, heights: 2};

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
  const sample = (source, w) => {  // a small copy to read: which chips are empty, and what colour is each one
    const h = Math.round(w * source.height / source.width), c = document.createElement('canvas');
    c.width = w; c.height = h;
    const g = c.getContext('2d', {willReadFrequently: true}); g.drawImage(source, 0, 0, w, h);
    return {w, h, d: g.getImageData(0, 0, w, h).data};
  };

  const heightMap = ({w, h, d}) => {  // blur his outline a few times: high in the middle of him, falling to nothing at the edge
    let a = new Float32Array(w * h).map((_, i) => d[i * 4 + 3] / 255);
    const blur = (src, step, lines, jump, n) => {
      const to = new Float32Array(src.length), R = 5;
      for (let l = 0; l < lines; l++) for (let i = 0; i < n; i++) {
        let sum = 0;
        for (let k = -R; k <= R; k++) sum += src[l * jump + clamp(i + k, 0, n - 1) * step];
        to[l * jump + i * step] = sum / (R * 2 + 1);
      }
      return to;
    };
    for (let n = 0; n < 3; n++) a = blur(blur(a, 1, h, w, w), w, w, 1, h);
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const g = c.getContext('2d'), out = g.createImageData(w, h);
    a.forEach((v, i) => { const t = clamp((v - .45) * 1.9) * 255; out.data.set([t, t, t, 255], i * 4); });
    g.putImageData(out, 0, 0);
    return c;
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
      if (p.extra || p.loose) continue;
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
    const size = small.matches ? 34 : 26;
    const order = l => l.map(c => [c, c.c[0] + c.c[1] * .5 + random() * 240]).sort((a, b) => a[1] - b[1]).map(v => v[0]);
    const from = order(cut(SCENES[k].panels(1), size)), to = order(cut(SCENES[k + 1].panels(0), size));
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
    const drawn = drawSheet(), poses = Object.keys(POSES), cast = document.createElement('canvas'), {width: w, height: h} = art.wave;
    cast.width = w * poses.length; cast.height = h;
    poses.forEach((id, i) => { cast.getContext('2d').drawImage(art[id], i * w, 0); rects['skunkie:' + id] = [i / poses.length, 0, 1 / poses.length, 1]; });
    pixels = {skunkie: sample(cast, 800), ui: sample(drawn, 400)};
    texture(UNIT.skunkie, cast); texture(UNIT.ui, drawn); texture(UNIT.heights, heightMap(pixels.skunkie));
    for (let k = 0; k < SCENES.length - 1; k++) flights[k] = flight(k);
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
      const [x, y, z, w, d, s] = p.contact;
      shadow([x, y, z], [w, 0, 0], [0, 0, -d], 34, s * .7 * fade);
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
  const pointer = {x: 0, y: 0, tx: 0, ty: 0};
  const draw = v => {
    const last = SCENES.length - 1, k = Math.min(last, Math.floor(v / 2)), hold = v - k * 2 <= 1 || k === last, h = clamp(v - k * 2), t = hold ? 0 : clamp(v - k * 2 - 1);
    const A = SCENES[k], B = SCENES[Math.min(last, k + 1)], e = ease(t), get = (s, n, x) => s[n] ? s[n](x) : 0;
    aim(mix(get(A, 'yaw', h), get(B, 'yaw', 0), e) + pointer.x * 7, mix(get(A, 'pitch', h), get(B, 'pitch', 0), e) + pointer.y * 4);
    gl.viewport(0, 0, canvas.width, canvas.height); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    const begin = () => {
      gl.useProgram(flat.p); gl.bindVertexArray(grid); gl.uniformMatrix4fv(flat.u.view, false, matrix); gl.uniformMatrix3fv(flat.u.turn, false, turn);
      gl.uniform1i(flat.u.heights, UNIT.heights); gl.uniform3f(flat.u.soft, 0, 0, 0); gl.uniform4f(flat.u.solid, 0, 0, 0, 0); gl.uniform4f(flat.u.aura, 0, 0, 0, 1);
    };
    begin(); gl.disable(gl.DEPTH_TEST);
    const ground = mix(A.floor || 0, B.floor || 0, e);
    if (ground > .01) shadow([4, -434, 0], [310, 0, 0], [0, 52, -150], 78, ground * .85);
    if (hold) { for (const p of A.panels(h)) drawFlat(p); return k; }
    // mid-change: loose things fade, everything else is chips, with a soft light behind
    const from = A.panels(1), to = B.panels(0);
    for (const p of from) if (p.extra || p.loose) drawFlat(p, 1 - part(t, 0, .18));
    for (const p of to) if (p.extra || p.loose) drawFlat(p, part(t, .82, 1));
    gl.uniform4f(flat.u.aura, .05, .6, .9, gloom > .6 ? 0 : 1);  // adds light on the dark theme, tints on the light one
    shadow([0, 0, -300], [640, 0, 0], [0, 640, 0], 300, .3 * Math.sin(Math.PI * t) / gloom);
    gl.uniform4f(flat.u.aura, 0, 0, 0, 1);
    gl.enable(gl.DEPTH_TEST);
    gl.useProgram(chip.p); gl.uniformMatrix4fv(chip.u.view, false, matrix); gl.uniformMatrix3fv(chip.u.turn, false, turn); gl.uniform1f(chip.u.t, t);
    for (const n of ['skunkie', 'ui']) gl.uniform1i(chip.u[n], UNIT[n]);
    gl.bindVertexArray(flights[k].vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, 36, flights[k].n);
    gl.disable(gl.DEPTH_TEST);
    return t < .5 ? k : k + 1;
  };

  /* ---------- Scroll ---------- */

  let marks = [], story = 0, goal = 0, moved = 0, last = 0, running = false, ready = false, current = -1;
  const measure = () => {
    const tall = innerHeight, tops = steps.map(s => s.getBoundingClientRect().top + scrollY);
    // A section's words stop at this line. Between two sections, Skunkie comes back for a moment while the words change.
    const line = parseFloat(getComputedStyle(steps[1].firstElementChild).top), span = tall * .92;
    marks = [[0, 0]];  // [scroll position, story position]
    for (let i = 1; i < tops.length; i++) {
      const to = tops[i] - line, a = STOPS[i - 1] * 2 + 1, b = STOPS[i] * 2;
      if (b - a === 1) marks.push([Math.max(4, to - span * .78), a], [to - span * .12, b]);
      else marks.push([to - span * 1.14, a], [to - span * .74, a + 1], [to - span * .52, a + 2], [to - span * .1, b]);
    }
    const bottom = document.documentElement.scrollHeight - tall;
    marks.push([Math.max(marks.at(-1)[0] + 1, Math.min(bottom, marks.at(-1)[0] + tall * .5)), STOPS.at(-1) * 2 + 1]);
  };
  const where = y => {
    for (let i = 1; i < marks.length; i++) if (y < marks[i][0]) return mix(marks[i - 1][1], marks[i][1], clamp((y - marks[i - 1][0]) / Math.max(1, marks[i][0] - marks[i - 1][0])));
    return marks.at(-1)[1];
  };
  const mark = k => {
    if (k === current) return;
    current = k;
    page.dataset.scene = k;
    k = STOPS.findLast(s => s <= k);  // Skunkie in between counts as the section before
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
    if (within > 0 && now - moved > 160) { target = change * 2 + (within < .42 ? 1 : 2); pace = 4.2; }  // stopped mid-change: finish it
    const step = (target - story) * (1 - Math.exp(-dt * pace)), most = dt * Math.max(2.4, Math.abs(target - story) * 1.5);
    story += clamp(step, -most, most);
    if (Math.abs(target - story) < .0008) story = target;
    pointer.x += (pointer.tx - pointer.x) * (1 - Math.exp(-dt * 5)); pointer.y += (pointer.ty - pointer.y) * (1 - Math.exp(-dt * 5));
    mark(draw(story));
    const still = story === target && Math.abs(pointer.tx - pointer.x) + Math.abs(pointer.ty - pointer.y) < .002;
    if (!still || now - moved < 220) requestAnimationFrame(tick); else running = false;
  };
  const wake = () => { if (ready && !running) { running = true; last = performance.now(); requestAnimationFrame(tick); } };
  const onScroll = () => {
    goal = where(scrollY); moved = performance.now();
    const b = steps[0].parentElement.getBoundingClientRect();
    page.classList.toggle('has-trail', goal > 1.6 && b.bottom > innerHeight * .9);
    steps.forEach((s, i) => { s.firstElementChild.style.opacity = small.matches && i && i < steps.length - 1 ? clamp((s.getBoundingClientRect().bottom - innerHeight * .78) / (innerHeight * .16)) : ''; });
    wake();
  };
  const onTheme = () => { gloom = document.documentElement.dataset.theme === 'light' ? .42 : .8; wake(); };

  const load = (key, src) => new Promise((yes, no) => { const i = new Image(); i.onload = () => { art[key] = i; yes(); }; i.onerror = no; i.src = src; });
  const giveUp = () => page.classList.remove('is-live', 'is-ready');
  const open = () => { setup(); ready = true; resize(); onTheme(); onScroll(); story = goal; page.classList.add('is-ready'); };
  const size = small.matches || innerWidth * devicePixelRatio < 1100 ? '' : '@2x';
  Promise.all([...Object.keys(POSES).map(id => load(id, `assets/skunkie/skunkie-${id}${size}.webp`)), ...['600', '450'].map(w => document.fonts.load(w + ' 30px Geist'))]).then(() => {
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
