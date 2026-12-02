import { useEffect, useRef } from 'react';

export interface CheerBurst {
  id: number;
  emojis: string[];
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  rotation: number;
  vr: number;
  alpha: number;
  color: string;
  emoji: string | null;
  width: number;
  height: number;
}

const CONFETTI_COLORS = ['#e11d48', '#6366f1', '#f59e0b', '#10b981', '#ec4899', '#38bdf8'];

export function CheersCanvas({ burst }: { burst: CheerBurst | null }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<Particle[]>([]);
  const rafRef = useRef<number | null>(null);

  useEffect(() => {
    if (!burst) return;
    if (typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      return;
    }

    const canvas = canvasRef.current;
    if (!canvas) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = window.innerWidth * dpr;
    canvas.height = window.innerHeight * dpr;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const originX = window.innerWidth * 0.5;
    const originY = window.innerHeight * 0.62;
    const emojiSet = burst.emojis.length > 0 ? burst.emojis : ['🎉', '✨', '💖', '🥳', '🌟'];

    // Spawn 2D confetti & floating celebration emojis
    for (let i = 0; i < 38; i += 1) {
      const isEmoji = i % 3 === 0;
      const angle = -Math.PI / 2 + (Math.random() - 0.5) * 1.9;
      const speed = 5 + Math.random() * 9;
      particlesRef.current.push({
        x: originX + (Math.random() - 0.5) * 180,
        y: originY + (Math.random() - 0.5) * 30,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 2,
        size: isEmoji ? 20 + Math.random() * 10 : 8,
        rotation: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.16,
        alpha: 1,
        color: CONFETTI_COLORS[i % CONFETTI_COLORS.length],
        emoji: isEmoji ? emojiSet[i % emojiSet.length] : null,
        width: 7 + Math.random() * 5,
        height: 4 + Math.random() * 4,
      });
    }

    const step = () => {
      const width = window.innerWidth;
      const height = window.innerHeight;
      if (canvas.width !== width * dpr || canvas.height !== height * dpr) {
        canvas.width = width * dpr;
        canvas.height = height * dpr;
      }

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, width, height);

      const next: Particle[] = [];
      for (const p of particlesRef.current) {
        p.x += p.vx;
        p.y += p.vy;
        p.vy += 0.24; // gravity
        p.vx *= 0.985; // drag
        p.rotation += p.vr;
        p.alpha -= 0.011;

        if (p.alpha > 0.02 && p.y < height + 40) {
          ctx.save();
          ctx.globalAlpha = Math.max(0, p.alpha);
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rotation);

          if (p.emoji) {
            ctx.font = `${p.size}px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(p.emoji, 0, 0);
          } else {
            ctx.fillStyle = p.color;
            ctx.fillRect(-p.width / 2, -p.height / 2, p.width, p.height);
          }

          ctx.restore();
          next.push(p);
        }
      }

      particlesRef.current = next;
      if (next.length > 0) {
        rafRef.current = window.requestAnimationFrame(step);
      } else {
        ctx.clearRect(0, 0, width, height);
        rafRef.current = null;
      }
    };

    if (!rafRef.current) {
      rafRef.current = window.requestAnimationFrame(step);
    }
  }, [burst]);

  useEffect(() => {
    return () => {
      if (rafRef.current) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-50 pointer-events-none w-full h-full"
    />
  );
}
