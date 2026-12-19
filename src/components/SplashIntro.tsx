import { useEffect, useRef, useState } from 'react';

interface SplashIntroProps {
  onFinish: () => void;
  enabled: boolean;
  appName: string;
  appSubtitle: string;
  logoSrc: string;
}

interface MagicParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  life: number;
  maxLife: number;
  kind: 'smoke' | 'spark' | 'suit';
  color: string;
  symbol?: string;
  rot: number;
  vrot: number;
}

const SUITS = ['♠', '♥', '♦', '♣', '★', '✦'];

export function SplashIntro({
  onFinish,
  enabled,
  appName,
  appSubtitle,
  logoSrc,
}: SplashIntroProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [phase, setPhase] = useState<'reveal' | 'vanish' | 'reappear' | 'done'>('reveal');
  const [fading, setFading] = useState(false);

  useEffect(() => {
    if (!enabled) {
      onFinish();
      return;
    }

    const vanishTimer = setTimeout(() => setPhase('vanish'), 750);
    const reappearTimer = setTimeout(() => setPhase('reappear'), 1450);
    const fadeTimer = setTimeout(() => setFading(true), 2550);
    const doneTimer = setTimeout(() => {
      setPhase('done');
      onFinish();
    }, 3050);

    const canvas = canvasRef.current;
    if (!canvas) {
      return () => {
        clearTimeout(vanishTimer);
        clearTimeout(reappearTimer);
        clearTimeout(fadeTimer);
        clearTimeout(doneTimer);
      };
    }

    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return () => {
        clearTimeout(vanishTimer);
        clearTimeout(reappearTimer);
        clearTimeout(fadeTimer);
        clearTimeout(doneTimer);
      };
    }

    let animId = 0;
    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();
    window.addEventListener('resize', resize);

    const particles: MagicParticle[] = [];

    const spawnSmokeBurst = (cx: number, cy: number, count: number) => {
      const smokeColors = [
        'rgba(245, 158, 11,',
        'rgba(16, 185, 129,',
        'rgba(251, 191, 36,',
        'rgba(148, 163, 184,',
      ];
      for (let i = 0; i < count; i++) {
        const angle = Math.random() * Math.PI * 2;
        const speed = 1.2 + Math.random() * 4.4;
        particles.push({
          x: cx + (Math.random() - 0.5) * 40,
          y: cy + (Math.random() - 0.5) * 40,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.6,
          size: 20 + Math.random() * 38,
          alpha: 0.42,
          life: 0,
          maxLife: 45 + Math.random() * 32,
          kind: 'smoke',
          color: smokeColors[i % smokeColors.length],
          rot: 0,
          vrot: 0,
        });
      }
    };

    const spawnSparkExplosion = (cx: number, cy: number, count: number) => {
      const colors = ['#fbbf24', '#fde68a', '#10b981', '#ffffff', '#f59e0b'];
      for (let i = 0; i < count; i++) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
        const speed = 2.2 + Math.random() * 5.2;
        const isSuit = i % 3 === 0;
        particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 0.4,
          size: isSuit ? 14 + Math.random() * 12 : 2 + Math.random() * 3.5,
          alpha: 1,
          life: 0,
          maxLife: 50 + Math.random() * 38,
          kind: isSuit ? 'suit' : 'spark',
          color: colors[i % colors.length],
          symbol: isSuit ? SUITS[Math.floor(Math.random() * SUITS.length)] : undefined,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.14,
        });
      }
    };

    const spawnAmbientSpark = (cx: number, cy: number) => {
      const angle = Math.random() * Math.PI * 2;
      const dist = 70 + Math.random() * 140;
      particles.push({
        x: cx + Math.cos(angle) * dist,
        y: cy + Math.sin(angle) * dist,
        vx: (Math.random() - 0.5) * 0.7,
        vy: -0.6 - Math.random() * 1.1,
        size: 1.8 + Math.random() * 2.8,
        alpha: 0.9,
        life: 0,
        maxLife: 45 + Math.random() * 35,
        kind: 'spark',
        color: Math.random() > 0.35 ? '#fbbf24' : '#34d399',
        rot: 0,
        vrot: 0,
      });
    };

    let frame = 0;

    const tick = () => {
      frame++;
      const cx = canvas.width / 2;
      const cy = canvas.height / 2 - 22;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (frame % 2 === 0) {
        spawnAmbientSpark(cx, cy);
      }

      // Sync magic bursts with logo vanish & reappear illusion!
      if (frame === 45) {
        spawnSmokeBurst(cx, cy, 26);
        spawnSparkExplosion(cx, cy, 38);
      }
      if (frame === 88) {
        spawnSmokeBurst(cx, cy, 20);
        spawnSparkExplosion(cx, cy, 46);
      }

      for (let i = particles.length - 1; i >= 0; i--) {
        const p = particles[i];
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.vrot;
        p.life++;

        const progress = p.life / p.maxLife;
        const opacity = p.alpha * (1 - progress);
        if (opacity <= 0.01 || p.life >= p.maxLife) {
          particles.splice(i, 1);
          continue;
        }

        if (p.kind === 'smoke') {
          p.vx *= 0.96;
          p.vy *= 0.96;
          p.size += 0.65;
          const grad = ctx.createRadialGradient(p.x, p.y, 2, p.x, p.y, p.size);
          grad.addColorStop(0, `${p.color}${opacity})`);
          grad.addColorStop(1, `${p.color}0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else if (p.kind === 'suit' && p.symbol) {
          p.vy += 0.04;
          p.vx *= 0.985;
          ctx.save();
          ctx.globalAlpha = opacity;
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot);
          ctx.font = `bold ${Math.round(p.size)}px serif`;
          ctx.fillStyle = p.color;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.shadowColor = '#f59e0b';
          ctx.shadowBlur = 10;
          ctx.fillText(p.symbol, 0, 0);
          ctx.restore();
        } else {
          p.vy += 0.025;
          ctx.save();
          ctx.globalAlpha = opacity;
          ctx.fillStyle = p.color;
          ctx.shadowColor = p.color;
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }

      animId = requestAnimationFrame(tick);
    };

    animId = requestAnimationFrame(tick);

    return () => {
      clearTimeout(vanishTimer);
      clearTimeout(reappearTimer);
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', resize);
    };
  }, [enabled, onFinish]);

  if (!enabled || phase === 'done') return null;

  return (
    <div
      className={`fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#06080f] transition-opacity duration-500 overflow-hidden ${
        fading ? 'opacity-0 pointer-events-none' : 'opacity-100'
      }`}
    >
      {/* Subtle golden theatrical spotlight behind stage */}
      <div
        className="absolute inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(circle at 50% 42%, rgba(245, 158, 11, 0.16) 0%, rgba(16, 185, 129, 0.07) 30%, rgba(6, 8, 15, 1) 70%)',
        }}
      />

      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none"
      />

      <div className="relative z-10 flex flex-col items-center gap-6 px-6 text-center">
        {/* Magic Stage Emblem with Levitate -> Vanish -> Card Fan -> Reappear Trick */}
        <div
          className="relative flex items-center justify-center w-48 h-48"
          style={{ perspective: '900px' }}
        >
          {/* Floating Illusion Cards fanning out from behind the logo */}
          <div
            aria-hidden="true"
            className={`magic-card-left absolute w-20 h-28 rounded-xl border border-amber-400/50 bg-[#14110b]/95 flex flex-col items-center justify-center text-amber-300 shadow-xl ${
              phase === 'vanish' ? 'magic-card-fan-out-left' : ''
            } ${phase === 'reappear' ? 'magic-card-return' : ''}`}
          >
            <span className="text-3xl leading-none">♠</span>
            <span className="text-[10px] font-bold tracking-widest mt-1">A</span>
          </div>
          <div
            aria-hidden="true"
            className={`magic-card-right absolute w-20 h-28 rounded-xl border border-emerald-400/50 bg-[#0b1612]/95 flex flex-col items-center justify-center text-emerald-300 shadow-xl ${
              phase === 'vanish' ? 'magic-card-fan-out-right' : ''
            } ${phase === 'reappear' ? 'magic-card-return' : ''}`}
          >
            <span className="text-3xl leading-none">♦</span>
            <span className="text-[10px] font-bold tracking-widest mt-1">A</span>
          </div>

          {/* Rotating Golden Astrolabe Ring */}
          <div
            className={`absolute inset-2 rounded-full border border-dashed border-amber-400/55 transition-all duration-500 ${
              phase === 'vanish'
                ? 'scale-150 opacity-0 rotate-180'
                : 'animate-[elgeniusSpin_9s_linear_infinite] opacity-100'
            }`}
          />

          {/* The Logo performing the vanish & reappear magic trick */}
          <div
            className={`relative w-36 h-36 rounded-full p-[3px] transition-all duration-500 ${
              phase === 'reveal'
                ? 'magic-logo-enter'
                : phase === 'vanish'
                ? 'magic-logo-vanish'
                : 'magic-logo-reappear'
            }`}
            style={{
              background:
                'conic-gradient(from 0deg, #f59e0b, #fde68a, #10b981, #f59e0b)',
              boxShadow: '0 0 50px rgba(245, 158, 11, 0.45)',
            }}
          >
            <div className="w-full h-full rounded-full overflow-hidden bg-[#090e1a]">
              <img
                src={logoSrc}
                alt={appName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          {/* Golden flash ring sweeping across during vanish/reappear */}
          {phase === 'vanish' && (
            <div className="absolute inset-0 rounded-full border-4 border-amber-300/90 animate-ping pointer-events-none" />
          )}
        </div>

        <div className="space-y-1.5">
          <h1
            className={`text-4xl sm:text-5xl font-extrabold tracking-wide brand-elgenius transition-all duration-500 ${
              phase === 'vanish' ? 'opacity-20 scale-95' : 'opacity-100 scale-100'
            }`}
          >
            {appName}
          </h1>
          <p className="text-sm sm:text-base text-amber-100/80 tracking-wide">
            {appSubtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={onFinish}
          className="mt-2 px-5 py-2 text-xs font-bold rounded-lg border border-amber-400/40 text-amber-200 hover:text-slate-950 hover:bg-amber-400 transition-colors cursor-pointer whitespace-nowrap"
        >
          دخول سريع
        </button>
      </div>
    </div>
  );
}
