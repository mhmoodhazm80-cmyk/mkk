import { useEffect, useRef } from 'react';
import type { MouseEffectId } from '../types/elgenius';

interface MouseCanvasProps {
  effect: MouseEffectId;
  animationsEnabled: boolean;
}

interface Particle {
  kind: MouseEffectId;
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  hue: number;
  char?: string;
  rotation?: number;
  vRot?: number;
}

interface Ripple {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
}

interface Bolt {
  points: { x: number; y: number }[];
  alpha: number;
  color: string;
}

interface TrailPoint {
  x: number;
  y: number;
  life: number;
}

const MATRIX_CHARS = '01ABCDEF#$%ELGENIUS';

export function MouseCanvas({ effect, animationsEnabled }: MouseCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const glowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const particles: Particle[] = [];
    const ripples: Ripple[] = [];
    const bolts: Bolt[] = [];
    const laserTrail: TrailPoint[] = [];

    let lastX = window.innerWidth / 2;
    let lastY = window.innerHeight / 2;
    let animId = 0;

    const handleMouseMove = (e: MouseEvent) => {
      const mx = e.clientX;
      const my = e.clientY;

      if (glowRef.current && animationsEnabled) {
        glowRef.current.style.transform = `translate3d(${mx - 220}px, ${my - 220}px, 0)`;
      }

      if (!animationsEnabled || effect === 'none') return;

      const dist = Math.hypot(mx - lastX, my - lastY);
      const prevX = lastX;
      const prevY = lastY;
      lastX = mx;
      lastY = my;

      if (effect === 'smoke') {
        const count = dist > 12 ? 3 : 1;
        for (let i = 0; i < count; i++) {
          particles.push({
            kind: 'smoke',
            x: mx + (Math.random() - 0.5) * 10,
            y: my + (Math.random() - 0.5) * 10,
            vx: (Math.random() - 0.5) * 0.9,
            vy: -0.6 - Math.random() * 0.9,
            size: 10 + Math.random() * 18,
            alpha: 0.28,
            life: 0,
            maxLife: 38 + Math.random() * 20,
            hue: 190 + Math.random() * 30,
          });
        }
      } else if (effect === 'fire') {
        const count = dist > 10 ? 4 : 2;
        for (let i = 0; i < count; i++) {
          particles.push({
            kind: 'fire',
            x: mx + (Math.random() - 0.5) * 12,
            y: my + (Math.random() - 0.5) * 12,
            vx: (Math.random() - 0.5) * 1.6,
            vy: -1.4 - Math.random() * 2.2,
            size: 5 + Math.random() * 11,
            alpha: 0.72,
            life: 0,
            maxLife: 24 + Math.random() * 18,
            hue: 10 + Math.random() * 38,
          });
        }
      } else if (effect === 'water') {
        if (dist > 8 || ripples.length === 0) {
          ripples.push({
            x: mx,
            y: my,
            radius: 4,
            maxRadius: 48 + Math.random() * 32,
            alpha: 0.48,
          });
        }
      } else if (effect === 'lightning') {
        if (dist > 6) {
          const pts = [{ x: prevX, y: prevY }];
          const segments = 4;
          for (let s = 1; s < segments; s++) {
            const t = s / segments;
            pts.push({
              x: prevX + (mx - prevX) * t + (Math.random() - 0.5) * 26,
              y: prevY + (my - prevY) * t + (Math.random() - 0.5) * 26,
            });
          }
          pts.push({ x: mx + (Math.random() - 0.5) * 16, y: my + (Math.random() - 0.5) * 16 });
          bolts.push({
            points: pts,
            alpha: 0.95,
            color: Math.random() > 0.3 ? '#38bdf8' : '#f43f5e',
          });
        }
      } else if (effect === 'stars') {
        const count = dist > 10 ? 3 : 1;
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 0.5 + Math.random() * 1.8;
          particles.push({
            kind: 'stars',
            x: mx,
            y: my,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed,
            size: 2.5 + Math.random() * 4,
            alpha: 0.95,
            life: 0,
            maxLife: 32 + Math.random() * 16,
            hue: 42 + Math.random() * 180,
            rotation: Math.random() * Math.PI,
            vRot: (Math.random() - 0.5) * 0.14,
          });
        }
      } else if (effect === 'snow') {
        const count = dist > 12 ? 3 : 1;
        for (let i = 0; i < count; i++) {
          particles.push({
            kind: 'snow',
            x: mx + (Math.random() - 0.5) * 26,
            y: my + (Math.random() - 0.5) * 14,
            vx: (Math.random() - 0.5) * 0.8,
            vy: 0.9 + Math.random() * 1.4,
            size: 2 + Math.random() * 3.5,
            alpha: 0.85,
            life: 0,
            maxLife: 48 + Math.random() * 24,
            hue: 200,
          });
        }
      } else if (effect === 'bubbles') {
        if (dist > 6 || particles.length < 3) {
          particles.push({
            kind: 'bubbles',
            x: mx + (Math.random() - 0.5) * 18,
            y: my + (Math.random() - 0.5) * 18,
            vx: (Math.random() - 0.5) * 0.8,
            vy: -0.9 - Math.random() * 1.3,
            size: 5 + Math.random() * 11,
            alpha: 0.72,
            life: 0,
            maxLife: 44 + Math.random() * 20,
            hue: 175 + Math.random() * 45,
          });
        }
      } else if (effect === 'matrix') {
        if (dist > 6) {
          particles.push({
            kind: 'matrix',
            x: mx + (Math.random() - 0.5) * 22,
            y: my,
            vx: 0,
            vy: 1.5 + Math.random() * 1.8,
            size: 12 + Math.random() * 4,
            alpha: 0.9,
            life: 0,
            maxLife: 34 + Math.random() * 18,
            hue: 142,
            char: MATRIX_CHARS[Math.floor(Math.random() * MATRIX_CHARS.length)],
          });
        }
      } else if (effect === 'laser') {
        laserTrail.push({ x: mx, y: my, life: 22 });
        if (laserTrail.length > 28) laserTrail.shift();
      } else if (effect === 'confetti') {
        const count = dist > 10 ? 4 : 2;
        for (let i = 0; i < count; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = 1 + Math.random() * 2.5;
          particles.push({
            kind: 'confetti',
            x: mx,
            y: my,
            vx: Math.cos(angle) * speed,
            vy: Math.sin(angle) * speed - 0.8,
            size: 4 + Math.random() * 5,
            alpha: 0.95,
            life: 0,
            maxLife: 36 + Math.random() * 18,
            hue: Math.floor(Math.random() * 360),
            rotation: Math.random() * Math.PI,
            vRot: (Math.random() - 0.5) * 0.25,
          });
        }
      }
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });

    const drawStar = (x: number, y: number, r: number, rot: number) => {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(rot);
      ctx.beginPath();
      for (let i = 0; i < 5; i++) {
        const a1 = (i * Math.PI * 2) / 5 - Math.PI / 2;
        const a2 = a1 + Math.PI / 5;
        if (i === 0) ctx.moveTo(Math.cos(a1) * r, Math.sin(a1) * r);
        else ctx.lineTo(Math.cos(a1) * r, Math.sin(a1) * r);
        ctx.lineTo(Math.cos(a2) * (r * 0.45), Math.sin(a2) * (r * 0.45));
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };

    const loop = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (animationsEnabled && effect !== 'none') {
        // Particles
        for (let i = particles.length - 1; i >= 0; i--) {
          const p = particles[i];
          p.x += p.vx;
          p.y += p.vy;
          p.life++;
          if (p.kind === 'confetti') p.vy += 0.08;
          if (p.rotation !== undefined && p.vRot !== undefined) {
            p.rotation += p.vRot;
          }

          const ratio = p.life / p.maxLife;
          if (ratio >= 1) {
            particles.splice(i, 1);
            continue;
          }
          const alpha = p.alpha * (1 - ratio);

          if (p.kind === 'smoke') {
            p.size += 0.35;
            const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, p.size);
            grad.addColorStop(0, `hsla(${p.hue}, 85%, 65%, ${alpha})`);
            grad.addColorStop(1, `hsla(${p.hue}, 85%, 65%, 0)`);
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
          } else if (p.kind === 'fire') {
            p.size = Math.max(1, p.size * 0.96);
            const grad = ctx.createRadialGradient(p.x, p.y, 0.5, p.x, p.y, p.size);
            grad.addColorStop(0, `hsla(${p.hue + 20}, 100%, 70%, ${alpha})`);
            grad.addColorStop(0.5, `hsla(${p.hue}, 98%, 55%, ${alpha * 0.7})`);
            grad.addColorStop(1, `hsla(0, 90%, 40%, 0)`);
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
          } else if (p.kind === 'stars') {
            ctx.fillStyle = `hsla(${p.hue}, 95%, 72%, ${alpha})`;
            drawStar(p.x, p.y, p.size, p.rotation || 0);
          } else if (p.kind === 'snow') {
            ctx.fillStyle = `rgba(224, 242, 254, ${alpha})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.fill();
          } else if (p.kind === 'bubbles') {
            ctx.strokeStyle = `hsla(${p.hue}, 90%, 70%, ${alpha})`;
            ctx.lineWidth = 1.4;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
            ctx.stroke();
            ctx.fillStyle = `hsla(${p.hue}, 90%, 85%, ${alpha * 0.2})`;
            ctx.fill();
          } else if (p.kind === 'matrix') {
            ctx.font = `bold ${p.size}px monospace`;
            ctx.fillStyle = `rgba(16, 185, 129, ${alpha})`;
            ctx.fillText(p.char || '1', p.x, p.y);
          } else if (p.kind === 'confetti') {
            ctx.save();
            ctx.translate(p.x, p.y);
            ctx.rotate(p.rotation || 0);
            ctx.fillStyle = `hsla(${p.hue}, 92%, 62%, ${alpha})`;
            ctx.fillRect(-p.size / 2, -p.size / 3, p.size, p.size * 0.65);
            ctx.restore();
          }
        }

        // Water ripples
        for (let i = ripples.length - 1; i >= 0; i--) {
          const r = ripples[i];
          r.radius += 1.6;
          const ratio = r.radius / r.maxRadius;
          if (ratio >= 1) {
            ripples.splice(i, 1);
            continue;
          }
          ctx.beginPath();
          ctx.arc(r.x, r.y, r.radius, 0, Math.PI * 2);
          ctx.strokeStyle = `rgba(6, 182, 212, ${r.alpha * (1 - ratio)})`;
          ctx.lineWidth = 1.6;
          ctx.stroke();
        }

        // Electric Lightning bolts
        for (let i = bolts.length - 1; i >= 0; i--) {
          const b = bolts[i];
          b.alpha -= 0.08;
          if (b.alpha <= 0.02) {
            bolts.splice(i, 1);
            continue;
          }
          ctx.save();
          ctx.beginPath();
          b.points.forEach((pt, idx) => {
            if (idx === 0) ctx.moveTo(pt.x, pt.y);
            else ctx.lineTo(pt.x, pt.y);
          });
          ctx.strokeStyle = b.color;
          ctx.globalAlpha = b.alpha;
          ctx.lineWidth = 2;
          ctx.shadowColor = b.color;
          ctx.shadowBlur = 12;
          ctx.stroke();
          ctx.restore();
        }

        // Laser Ribbon
        if (laserTrail.length > 1) {
          for (let i = laserTrail.length - 1; i >= 0; i--) {
            laserTrail[i].life -= 1;
            if (laserTrail[i].life <= 0) laserTrail.splice(i, 1);
          }
          if (laserTrail.length > 1) {
            ctx.save();
            for (let i = 1; i < laserTrail.length; i++) {
              const p0 = laserTrail[i - 1];
              const p1 = laserTrail[i];
              const alpha = Math.max(0, p1.life / 22);
              ctx.beginPath();
              ctx.moveTo(p0.x, p0.y);
              ctx.lineTo(p1.x, p1.y);
              ctx.strokeStyle = `rgba(236, 72, 153, ${alpha})`;
              ctx.lineWidth = 3 * alpha;
              ctx.shadowColor = '#06b6d4';
              ctx.shadowBlur = 10;
              ctx.stroke();
            }
            ctx.restore();
          }
        }
      }

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', handleMouseMove);
    };
  }, [effect, animationsEnabled]);

  return (
    <>
      <div
        ref={glowRef}
        aria-hidden="true"
        className="fixed top-0 left-0 w-[440px] h-[440px] rounded-full pointer-events-none z-0 transition-transform duration-150 ease-out opacity-25"
        style={{
          background:
            'radial-gradient(circle, var(--primary-glow) 0%, rgba(139,92,246,0.08) 45%, transparent 70%)',
          display: animationsEnabled ? 'block' : 'none',
        }}
      />
      <canvas
        ref={canvasRef}
        aria-hidden="true"
        className="fixed inset-0 w-full h-full pointer-events-none z-20"
      />
    </>
  );
}
