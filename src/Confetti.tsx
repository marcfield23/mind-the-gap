import {useEffect, useRef} from 'react';

type Particle = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  height: number;
  color: string;
  rotation: number;
  spin: number;
  wobble: number;
  wobbleSpeed: number;
  shape: 'rect' | 'circle';
  opacity: number;
};

const BASE_COLORS = [
  '#f0b971', // Canal Gold
  '#9bdfcb', // GVB Mint
  '#f08c7d', // Tulip Coral
  '#7eb8f2', // Prinsen Sky
  '#f07c3e', // Oranje
  '#b89cf2', // Lavender
  '#fff6d6', // Cream
];

const DURATION_MS = 4600;
const FADE_START_MS = 3200;

export function Confetti({accentColor}: {accentColor?: string}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const palette = accentColor ? [accentColor, accentColor, ...BASE_COLORS] : BASE_COLORS;
    const pickColor = () => palette[Math.floor(Math.random() * palette.length)];

    let width = 0;
    let height = 0;
    const resize = () => {
      const rect = canvas.getBoundingClientRect();
      width = rect.width;
      height = rect.height;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      if (width > 0 && height > 0) {
        canvas.width = Math.round(width * dpr);
        canvas.height = Math.round(height * dpr);
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      }
    };
    resize();

    const particles: Particle[] = [];
    const spawnBurst = (originX: number, originY: number, dirX: number, count: number) => {
      for (let i = 0; i < count; i++) {
        const angle = (dirX === 0 ? Math.PI / 2 : dirX > 0 ? -1.05 : -Math.PI + 1.05) + (Math.random() - 0.5) * 0.9;
        const speed = dirX === 0 ? 120 + Math.random() * 140 : 210 + Math.random() * 240;
        const size = 5 + Math.random() * 5;
        particles.push({
          x: originX + (Math.random() - 0.5) * 18,
          y: originY + (Math.random() - 0.5) * 12,
          vx: Math.cos(angle) * speed + dirX * (20 + Math.random() * 60),
          vy: Math.sin(angle) * speed - (dirX === 0 ? 0 : 70 + Math.random() * 90),
          size,
          height: size * (0.45 + Math.random() * 0.55),
          color: pickColor(),
          rotation: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 11,
          wobble: Math.random() * Math.PI * 2,
          wobbleSpeed: 3 + Math.random() * 4,
          shape: Math.random() < 0.22 ? 'circle' : 'rect',
          opacity: 1,
        });
      }
    };

    const w = Math.max(320, width);
    const h = Math.max(220, height);
    spawnBurst(w * 0.12, h * 0.78, 1, 42);
    spawnBurst(w * 0.88, h * 0.78, -1, 42);
    spawnBurst(w * 0.5, -10, 0, 26);

    let rafId = 0;
    let startTime = 0;
    let prevTime = 0;
    let secondBurstDone = false;

    const frame = (now: number) => {
      if (!startTime) {
        startTime = now;
        prevTime = now;
      }
      const elapsed = now - startTime;
      const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) / 1000));
      prevTime = now;

      if (!secondBurstDone && elapsed > 650) {
        secondBurstDone = true;
        spawnBurst(width * 0.28, -8, 0, 18);
        spawnBurst(width * 0.72, -8, 0, 18);
      }

      ctx.clearRect(0, 0, width, height);
      const globalFade = elapsed > FADE_START_MS ? Math.max(0, 1 - (elapsed - FADE_START_MS) / (DURATION_MS - FADE_START_MS)) : 1;

      for (const p of particles) {
        p.vy += 320 * dt;
        p.vx *= Math.pow(0.45, dt);
        p.vy *= Math.pow(0.75, dt);
        p.wobble += p.wobbleSpeed * dt;
        p.x += (p.vx + Math.sin(p.wobble) * 32) * dt;
        p.y += p.vy * dt;
        p.rotation += p.spin * dt;

        const alpha = p.opacity * globalFade;
        if (alpha <= 0.01 || p.y > height + 24) continue;

        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation);
        ctx.scale(1, Math.cos(p.wobble * 1.4));
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        if (p.shape === 'circle') {
          ctx.beginPath();
          ctx.arc(0, 0, p.size * 0.45, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillRect(-p.size / 2, -p.height / 2, p.size, p.height);
        }
        ctx.restore();
      }

      if (elapsed < DURATION_MS) {
        rafId = requestAnimationFrame(frame);
      } else {
        ctx.clearRect(0, 0, width, height);
      }
    };

    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    rafId = requestAnimationFrame(frame);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
    };
  }, [accentColor]);

  return <canvas ref={canvasRef} className="tram-confetti" aria-hidden="true" />;
}
