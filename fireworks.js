const GRAVITY = 0.045;
const DRAG = 0.985;
const ROCKET_FRAMES = 34;
const BURST_PARTICLES = 90;
const SHOW_BURSTS = 7;
const SHOW_GAP_MS = 380;

export function createSky(canvas) {
  const context = canvas.getContext('2d');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let particles = [];
  let rockets = [];
  let frameId = 0;

  function resize() {
    const ratio = window.devicePixelRatio || 1;
    canvas.width = Math.floor(window.innerWidth * ratio);
    canvas.height = Math.floor(window.innerHeight * ratio);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
  }

  function burst(x, y, colors) {
    for (let i = 0; i < BURST_PARTICLES; i++) {
      const angle = (Math.PI * 2 * i) / BURST_PARTICLES + Math.random() * 0.2;
      const speed = 1.6 + Math.random() * 3.4;
      particles.push({
        x,
        y,
        px: x,
        py: y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        life: 1,
        decay: 0.009 + Math.random() * 0.012,
        color: colors[i % colors.length],
      });
    }
  }

  function step() {
    context.clearRect(0, 0, window.innerWidth, window.innerHeight);
    context.globalCompositeOperation = 'lighter';
    rockets = rockets.filter((rocket) => {
      rocket.frame++;
      const t = rocket.frame / ROCKET_FRAMES;
      const eased = 1 - (1 - t) * (1 - t);
      const x = rocket.fromX + (rocket.toX - rocket.fromX) * eased;
      const y = rocket.fromY + (rocket.toY - rocket.fromY) * eased;
      context.strokeStyle = rocket.colors[0];
      context.lineWidth = 2.5;
      context.beginPath();
      context.moveTo(rocket.x, rocket.y);
      context.lineTo(x, y);
      context.stroke();
      rocket.x = x;
      rocket.y = y;
      if (rocket.frame >= ROCKET_FRAMES) {
        burst(x, y, rocket.colors);
        return false;
      }
      return true;
    });
    particles = particles.filter((p) => {
      p.px = p.x;
      p.py = p.y;
      p.vx *= DRAG;
      p.vy = p.vy * DRAG + GRAVITY;
      p.x += p.vx;
      p.y += p.vy;
      p.life -= p.decay;
      if (p.life <= 0) return false;
      context.globalAlpha = Math.min(1, p.life * 1.4);
      context.strokeStyle = p.color;
      context.lineWidth = 2;
      context.beginPath();
      context.moveTo(p.px, p.py);
      context.lineTo(p.x, p.y);
      context.stroke();
      return true;
    });
    context.globalAlpha = 1;
    context.globalCompositeOperation = 'source-over';
    frameId = particles.length || rockets.length ? window.requestAnimationFrame(step) : 0;
  }

  function run() {
    if (!frameId) frameId = window.requestAnimationFrame(step);
  }

  function launch(toX, toY, colors) {
    if (reducedMotion.matches) return;
    const fromX = toX + (Math.random() - 0.5) * 80;
    const fromY = window.innerHeight + 10;
    rockets.push({ fromX, fromY, toX, toY, x: fromX, y: fromY, frame: 0, colors });
    run();
  }

  function show(palettes) {
    if (reducedMotion.matches) return;
    for (let i = 0; i < SHOW_BURSTS; i++) {
      window.setTimeout(() => {
        const x = window.innerWidth * (0.15 + Math.random() * 0.7);
        const y = window.innerHeight * (0.12 + Math.random() * 0.3);
        launch(x, y, palettes[i % palettes.length]);
      }, i * SHOW_GAP_MS);
    }
  }

  resize();
  window.addEventListener('resize', resize);
  return { launch, show };
}
