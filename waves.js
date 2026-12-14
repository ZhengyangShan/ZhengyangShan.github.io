// The artwork is a 2172 × 724 panorama. Only the water needs a continuous redraw.
(() => {
  const photo = document.querySelector('.ocean img');
  const canvas = document.querySelector('.ocean canvas');
  const toggle = document.querySelector('.wave-toggle');
  const ctx = canvas.getContext('2d');
  if (!ctx || !window.ResizeObserver || !window.IntersectionObserver) return;

  // Each swell has a frequency, direction, height at the foreground and initial phase.
  // Deep-water waves have a wave number proportional to frequency squared.
  const waves = [
    [2, .24, 4.6, .7], [3, -.41, 3.2, 4.1], [3, .65, 1.7, 1.8],
    [4, -.13, 1.9, 2.5], [5, .38, 1.15, .2], [6, -.57, .8, 4.6],
    [7, .17, .62, 3.4], [9, -.32, .32, 5.3]
  ].map(([rate, angle, height, phase]) => {
    const k = .78 * rate * rate;
    return { rate, height, phase, k, x: Math.sin(angle), z: Math.cos(angle) };
  });

  const waterFraction = .472;
  const waterHeight = 724 * waterFraction;
  const stepX = 10;
  const stepY = 3;
  const clamp = x => Math.max(0, Math.min(1, x));

  // Leave the original photograph visible until the night sky fades in.
  function paintNightSky(c, width, height) {
    const gradient = c.createLinearGradient(0, 0, 0, height);
    const colors = ['#060e25', '#122649', '#274e82', '#6695ba'];
    [0, .35, .76, 1].forEach((stop, i) => gradient.addColorStop(stop, colors[i]));
    c.fillStyle = gradient;
    c.fillRect(0, 0, width, height);

    // Use the same seed at every size so stars don't jump on rotation.
    let seed = 73;
    const random = () => (seed = seed * 16807 % 2147483647) / 2147483647;
    c.fillStyle = '#effaff';
    for (let i = 0; i < 380; i++) {
      const x = random() * width, y = random() * height;
      const size = .35 + random() ** 5;
      c.globalAlpha = (.25 + random() * .72) * (1 - .65 * y / height);
      c.beginPath();
      c.arc(x, y, size, 0, Math.PI * 2);
      c.fill();
    }
  }

  function makeSurface(width, height, x0, scale, texture, pixels) {
    const columns = Math.ceil(width / stepX) + 1;
    let above = new Float32Array(columns * 3);
    let below = new Float32Array(columns * 3);

    // Project the surface into the camera. Distant ripples are smaller and more
    // tightly spaced. Fade the shortest waves out before they can cause flicker.
    function row(values, y, time, ripples) {
      const depth = y / (waterHeight * scale);
      const z = 4.8 / Math.max(.05, depth);
      for (let i = 0; i < columns; i++) {
        const u = x0 + i * stepX / scale;
        const ray = (u - 1086) / 1340;
        let lift = 0, drift = 0, slope = 0;
        for (const w of waves) {
          const phase = w.k * z * (ray * w.x + w.z) + w.phase + time * w.rate;
          const amplitude = w.height * clamp(depth * depth * 55 / w.k);
          const orbit = amplitude * Math.cos(phase);
          lift += amplitude * Math.sin(phase);
          drift += orbit * (w.x - ray * w.z);
          slope += orbit * w.k * w.z;
        }
        // A short wave packet spreads outward, foreshortened toward the horizon.
        for (const ripple of ripples) {
          const across = i * stepX - ripple.x;
          const along = (y - ripple.y) * 2.8;
          const radius = Math.sqrt(across * across + along * along) / ripple.density;
          const phase = radius - ripple.age * 102;
          if (Math.abs(phase) > 32) continue;
          const ring = Math.exp(-phase * phase / 196) * (1 - ripple.age) * Math.min(1, radius / 12);
          lift += 12 * ring * Math.sin(phase * .42);
          slope += 108 * ring * Math.cos(phase * .42);
        }
        // Keep the horizon, the distant boat and the buoy steady.
        const buoy = Math.hypot((u - 1731) / 23, (depth * waterHeight - 66) / 24);
        const weight = clamp((depth - .055) * 12) * clamp(buoy - .7);
        const edge = clamp(Math.min(u, 2172 - u) / 16);
        values[3 * i] = drift * depth * weight * scale * edge;
        values[3 * i + 1] = lift * depth * depth * weight * scale * .56 * clamp((1 - depth) * 21);
        values[3 * i + 2] = weight * slope * .23;
      }
    }

    // Interpolate the wave mesh, then sample the photograph with subpixel precision.
    return function render(seconds, ripples = []) {
      const time = seconds * Math.PI / 4;
      row(above, 0, time, ripples);
      let dst = 0;
      for (let y = 0; y < height; y++) {
        const t = (y % stepY) / stepY;
        if (t === 0) {
          if (y) [above, below] = [below, above];
          row(below, y + stepY, time, ripples);
        }
        let dx = above[0] * (1 - t) + below[0] * t;
        let dy = above[1] * (1 - t) + below[1] * t;
        let light = above[2] * (1 - t) + below[2] * t;
        for (let i = 1, x = 0; i < columns; i++) {
          const j = i * 3;
          const sx = (above[j] * (1 - t) + below[j] * t - dx) / stepX;
          const sy = (above[j + 1] * (1 - t) + below[j + 1] * t - dy) / stepX;
          const sl = (above[j + 2] * (1 - t) + below[j + 2] * t - light) / stepX;
          const end = Math.min(width, i * stepX);
          for (; x < end; x++, dst += 4, dx += sx, dy += sy, light += sl) {
            // Some local-file viewers disallow pixel reads. In that case animate
            // only the reflections over the untouched photo.
            if (!texture) {
              const glow = light * 2.3;
              pixels[dst] = glow > 0 ? 255 : 5;
              pixels[dst + 1] = glow > 0 ? 209 : 24;
              pixels[dst + 2] = glow > 0 ? 142 : 46;
              pixels[dst + 3] = Math.abs(glow);
              continue;
            }
            const u = Math.max(0, Math.min(width - 1.001, x + dx));
            const v = Math.max(0, Math.min(height - 1.001, y + dy));
            const left = Math.floor(u), top = Math.floor(v);
            const a = u - left, b = v - top;
            let p = 4 * (top * width + left);
            let q = p + 4 * width;
            for (let c = 0; c < 3; c++, p++, q++) {
              const upper = texture[p] * (1 - a) + texture[p + 4] * a;
              const lower = texture[q] * (1 - a) + texture[q + 4] * a;
              const value = upper * (1 - b) + lower * b;
              pixels[dst + c] = value + light;
            }
            pixels[dst + 3] = 255;
          }
        }
      }
    };
  }

  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduced.matches;
  let visible = false;
  let render, frame, request, previous;
  let seconds = 0;
  const ripples = [];
  const nightSky = document.querySelector('.night-sky');

  function drawWater() {
    render(seconds, ripples);
    ctx.putImageData(frame, 0, 0);
  }

  function animate(now) {
    request = requestAnimationFrame(animate);
    if (previous !== undefined && now - previous < 1000 / 30 - 1) return;
    const delta = previous === undefined ? 0 : Math.min(100, now - previous) / 1000;
    seconds = (seconds + delta) % 8;
    for (const ripple of ripples) ripple.age += delta;
    while (ripples[0]?.age >= 1) ripples.shift();
    previous = now;
    drawWater();
  }

  function sync() {
    const label = paused ? 'Play waves' : 'Pause waves';
    toggle.setAttribute('aria-label', label);
    toggle.title = label;
    toggle.classList.toggle('paused', paused);
    if (render && visible && !paused && !document.hidden) {
      if (request === undefined) request = requestAnimationFrame(animate);
    } else {
      cancelAnimationFrame(request);
      request = previous = undefined;
    }
  }

  function resize() {
    const box = photo.getBoundingClientRect();
    if (!box.width || !box.height || !photo.naturalWidth) return;
    const zoom = Math.max(box.width / photo.naturalWidth, box.height / photo.naturalHeight);
    const style = getComputedStyle(photo);
    const offset = parseFloat(style.objectPosition) / 100;
    const skyHeight = box.height * (1 - waterFraction);
    const resolution = Math.min(2, window.devicePixelRatio);
    nightSky.width = Math.round(box.width * resolution);
    nightSky.height = Math.round(skyHeight * resolution);
    const skyContext = nightSky.getContext('2d');
    skyContext.scale(resolution, resolution);
    paintNightSky(skyContext, box.width, skyHeight);

    const x0 = (photo.naturalWidth - box.width / zoom) * offset;
    const density = Math.min(window.devicePixelRatio, 1 / zoom, 1600 / box.width);
    const width = canvas.width = Math.max(2, Math.round(box.width * density));
    const height = canvas.height = Math.max(2, Math.round(box.height * waterFraction * density));
    const scale = density * zoom;
    ripples.length = 0;
    let texture;
    try {
      ctx.drawImage(photo, x0, 724 - waterHeight, box.width / zoom, box.height * waterFraction / zoom,
        0, 0, width, height);
      texture = ctx.getImageData(0, 0, width, height).data;
    } catch {
      ctx.clearRect(0, 0, width, height);
    }
    frame = ctx.createImageData(width, height);
    render = makeSurface(width, height, x0, scale, texture, frame.data);
    drawWater();
    canvas.hidden = toggle.hidden = false;
    sync();
  }

  function rippleAt(event) {
    if (!render || paused || reduced.matches || !visible || event.target.closest('a, button')) return;
    const last = ripples[ripples.length - 1];
    if (last && last.age < .2) return;
    const bounds = canvas.getBoundingClientRect();
    const density = canvas.width / bounds.width;
    const x = (event.clientX - bounds.left) * density;
    const y = (event.clientY - bounds.top) * density;
    if (y < canvas.height * .09 || y > canvas.height) return;
    if (last && Math.hypot(x - last.x, y - last.y) < 20 * density && event.type === 'pointermove') return;
    if (ripples.length === 3) ripples.shift();
    ripples.push({ x, y, density, age: 0 });
  }

  const hero = photo.closest('.hero');
  hero.addEventListener('pointerdown', rippleAt, { passive: true });
  hero.addEventListener('pointermove', event => {
    if (event.pointerType === 'mouse') rippleAt(event);
  }, { passive: true });
  toggle.addEventListener('click', () => { paused = !paused; sync(); });
  reduced.addEventListener('change', () => { paused = reduced.matches; sync(); });
  document.addEventListener('visibilitychange', sync);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    sync();
  }).observe(canvas.parentElement);
  new ResizeObserver(resize).observe(photo);
  photo.addEventListener('load', resize);
})();
