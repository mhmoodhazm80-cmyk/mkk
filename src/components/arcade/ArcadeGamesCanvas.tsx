import { useEffect, useRef, useState } from 'react';
import { RotateCcw, Play } from 'lucide-react';
import type { ArcadeProgress, GameId } from '../../types/arcade';

export interface CanvasGameProps {
  gameId: 'snake' | 'bricks' | 'space' | 'dash' | 'dodge';
  progress: ArcadeProgress;
  onRecordScore: (gameId: GameId, score: number, baseCoins: number) => void;
}

export function ArcadeCanvasGame({ gameId, progress, onRecordScore }: CanvasGameProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hud, setHud] = useState({ score: 0, wave: 1, extra: '' });
  const [gameOver, setGameOver] = useState(false);
  const [runKey, setRunKey] = useState(0);

  const progressRef = useRef(progress);
  progressRef.current = progress;
  const onRecordRef = useRef(onRecordScore);
  onRecordRef.current = onRecordScore;

  // Touch / button bridge
  const inputRef = useRef<{
    dir?: string;
    xNorm?: number;
    yNorm?: number;
    left?: boolean;
    right?: boolean;
    up?: boolean;
    down?: boolean;
    jumpPressed?: boolean;
  }>({});

  useEffect(() => {
    setGameOver(false);
    setHud({ score: 0, wave: 1, extra: '' });
    inputRef.current = {};

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 640;
    const H = 400;
    canvas.width = W;
    canvas.height = H;

    let rafId = 0;
    let alive = true;
    let ended = false;
    let lastTime = performance.now();

    const finish = (finalScore: number) => {
      if (ended) return;
      ended = true;
      alive = false;
      setGameOver(true);
      const baseCoins = Math.max(1, Math.floor(finalScore / 25));
      onRecordRef.current(gameId, finalScore, baseCoins);
    };

    const upg = progressRef.current.upgrades;

    // =================== 1. NEON SNAKE EVO ===================
    if (gameId === 'snake') {
      const CELL = 20;
      const COLS = W / CELL;
      const ROWS = H / CELL;
      let snake = [
        { x: 10, y: 10 },
        { x: 9, y: 10 },
        { x: 8, y: 10 },
      ];
      let dx = 1;
      let dy = 0;
      let nextDx = 1;
      let nextDy = 0;
      let food = { x: 18, y: 10, gold: false };
      let shieldItem: { x: number; y: number } | null = null;
      let shields = upg.snakeShield;
      let score = 0;
      let combo = 1;
      let comboTimer = 0;
      let stepAcc = 0;

      const spawnFood = () => {
        for (let i = 0; i < 60; i++) {
          const fx = Math.floor(Math.random() * COLS);
          const fy = Math.floor(Math.random() * ROWS);
          if (!snake.some((s) => s.x === fx && s.y === fy)) {
            food = { x: fx, y: fy, gold: Math.random() < 0.22 };
            break;
          }
        }
        if (!shieldItem && Math.random() < 0.14) {
          shieldItem = {
            x: Math.floor(Math.random() * COLS),
            y: Math.floor(Math.random() * ROWS),
          };
        }
      };
      spawnFood();

      const setDirection = (nx: number, ny: number) => {
        if (nx === -dx && ny === -dy) return;
        nextDx = nx;
        nextDy = ny;
      };

      const onKey = (e: KeyboardEvent) => {
        const k = e.key.toLowerCase();
        if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' '].includes(k)) {
          e.preventDefault();
        }
        if (k === 'arrowup' || k === 'w') setDirection(0, -1);
        else if (k === 'arrowdown' || k === 's') setDirection(0, 1);
        else if (k === 'arrowleft' || k === 'a') setDirection(-1, 0);
        else if (k === 'arrowright' || k === 'd') setDirection(1, 0);
      };
      window.addEventListener('keydown', onKey);

      const loop = (now: number) => {
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;

        if (inputRef.current.dir) {
          const d = inputRef.current.dir;
          inputRef.current.dir = undefined;
          if (d === 'up') setDirection(0, -1);
          if (d === 'down') setDirection(0, 1);
          if (d === 'left') setDirection(-1, 0);
          if (d === 'right') setDirection(1, 0);
        }

        if (comboTimer > 0) {
          comboTimer -= dt;
          if (comboTimer <= 0) combo = 1;
        }

        const level = 1 + Math.floor(score / 120);
        const stepInterval = Math.max(0.052, 0.135 - (level - 1) * 0.008);
        stepAcc += dt;

        while (stepAcc >= stepInterval && alive) {
          stepAcc -= stepInterval;
          dx = nextDx;
          dy = nextDy;
          let nx = snake[0].x + dx;
          let ny = snake[0].y + dy;

          const hitWall = nx < 0 || nx >= COLS || ny < 0 || ny >= ROWS;
          const hitSelf = snake.some((s) => s.x === nx && s.y === ny);

          if (hitWall || hitSelf) {
            if (shields > 0) {
              shields--;
              if (hitWall) {
                nx = (nx + COLS) % COLS;
                ny = (ny + ROWS) % ROWS;
              } else {
                // Trim tail slightly on shield save
                snake = snake.slice(0, Math.max(3, Math.floor(snake.length / 2)));
              }
            } else {
              finish(score);
              break;
            }
          }

          const head = { x: nx, y: ny };
          snake.unshift(head);

          if (head.x === food.x && head.y === food.y) {
            const pts = (food.gold ? 35 : 15) * combo;
            score += pts;
            combo = Math.min(6, combo + 1);
            comboTimer = 4.5;
            spawnFood();
          } else {
            snake.pop();
          }

          if (shieldItem && head.x === shieldItem.x && head.y === shieldItem.y) {
            shields++;
            shieldItem = null;
          }

          setHud({
            score,
            wave: level,
            extra: `دروع: ${shields} · كومبو ×${combo}`,
          });
        }

        // Draw
        ctx.fillStyle = '#070c18';
        ctx.fillRect(0, 0, W, H);
        ctx.strokeStyle = 'rgba(255,255,255,0.03)';
        for (let gx = 0; gx < W; gx += CELL) {
          ctx.beginPath();
          ctx.moveTo(gx, 0);
          ctx.lineTo(gx, H);
          ctx.stroke();
        }
        for (let gy = 0; gy < H; gy += CELL) {
          ctx.beginPath();
          ctx.moveTo(0, gy);
          ctx.lineTo(W, gy);
          ctx.stroke();
        }

        // Food
        ctx.fillStyle = food.gold ? '#fbbf24' : '#ef4444';
        ctx.beginPath();
        ctx.arc(food.x * CELL + CELL / 2, food.y * CELL + CELL / 2, food.gold ? 8 : 7, 0, Math.PI * 2);
        ctx.fill();

        if (shieldItem) {
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(shieldItem.x * CELL + CELL / 2, shieldItem.y * CELL + CELL / 2, 7, 0, Math.PI * 2);
          ctx.fill();
        }

        // Snake
        snake.forEach((seg, idx) => {
          ctx.fillStyle = idx === 0 ? '#34d399' : idx % 2 === 0 ? '#10b981' : '#059669';
          ctx.fillRect(seg.x * CELL + 2, seg.y * CELL + 2, CELL - 4, CELL - 4);
        });

        if (alive) rafId = requestAnimationFrame(loop);
      };

      rafId = requestAnimationFrame(loop);
      return () => {
        alive = false;
        cancelAnimationFrame(rafId);
        window.removeEventListener('keydown', onKey);
      };
    }

    // =================== 2. CYBER BRICK BREAKER ===================
    if (gameId === 'bricks') {
      const basePaddleW = 96 + upg.brickPaddle * 16;
      let paddleW = basePaddleW;
      let wideTimer = 0;
      let paddleX = (W - paddleW) / 2;
      let lives = 3;
      let wave = 1;
      let score = 0;

      interface Ball {
        x: number;
        y: number;
        vx: number;
        vy: number;
      }
      interface Brick {
        x: number;
        y: number;
        w: number;
        h: number;
        hp: number;
        maxHp: number;
        tnt: boolean;
      }
      interface Drop {
        x: number;
        y: number;
        type: 'multi' | 'wide' | 'life';
      }

      let balls: Ball[] = [{ x: W / 2, y: H - 55, vx: 210, vy: -240 }];
      let bricks: Brick[] = [];
      let drops: Drop[] = [];

      const buildWave = (wNum: number) => {
        bricks = [];
        const cols = 9;
        const rows = Math.min(7, 3 + Math.floor(wNum / 2));
        const bw = (W - 60) / cols;
        const bh = 20;
        const colorsMax = Math.min(3, 1 + Math.floor((wNum - 1) / 2));
        for (let r = 0; r < rows; r++) {
          for (let c = 0; c < cols; c++) {
            const hp = Math.min(3, 1 + ((r + wNum) % colorsMax));
            bricks.push({
              x: 30 + c * bw + 2,
              y: 38 + r * (bh + 6),
              w: bw - 4,
              h: bh,
              hp,
              maxHp: hp,
              tnt: Math.random() < 0.08,
            });
          }
        }
      };
      buildWave(1);

      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'ArrowLeft' || e.key === 'a') inputRef.current.left = true;
        if (e.key === 'ArrowRight' || e.key === 'd') inputRef.current.right = true;
      };
      const onKeyUp = (e: KeyboardEvent) => {
        if (e.key === 'ArrowLeft' || e.key === 'a') inputRef.current.left = false;
        if (e.key === 'ArrowRight' || e.key === 'd') inputRef.current.right = false;
      };
      const onMove = (e: PointerEvent) => {
        const rect = canvas.getBoundingClientRect();
        const rel = ((e.clientX - rect.left) / rect.width) * W;
        paddleX = Math.max(0, Math.min(W - paddleW, rel - paddleW / 2));
      };
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      canvas.addEventListener('pointermove', onMove);

      const loop = (now: number) => {
        const dt = Math.min(0.03, (now - lastTime) / 1000);
        lastTime = now;

        if (inputRef.current.left) paddleX = Math.max(0, paddleX - 420 * dt);
        if (inputRef.current.right) paddleX = Math.min(W - paddleW, paddleX + 420 * dt);

        if (wideTimer > 0) {
          wideTimer -= dt;
          if (wideTimer <= 0) paddleW = basePaddleW;
        }

        // Update drops
        for (let i = drops.length - 1; i >= 0; i--) {
          const d = drops[i];
          d.y += 150 * dt;
          if (d.y >= H - 28 && d.y <= H - 10 && d.x >= paddleX && d.x <= paddleX + paddleW) {
            if (d.type === 'multi' && balls.length < 6) {
              const b = balls[0] || { x: paddleX + paddleW / 2, y: H - 40, vx: 190, vy: -240 };
              balls.push({ x: b.x, y: b.y, vx: -b.vx, vy: -Math.abs(b.vy) });
              balls.push({ x: b.x, y: b.y, vx: b.vx * 0.7, vy: -Math.abs(b.vy) });
            } else if (d.type === 'wide') {
              paddleW = Math.min(200, basePaddleW + 48);
              wideTimer = 10;
            } else if (d.type === 'life') {
              lives = Math.min(6, lives + 1);
            }
            drops.splice(i, 1);
          } else if (d.y > H + 20) {
            drops.splice(i, 1);
          }
        }

        // Update balls
        const speedMul = 1 + Math.min(0.8, (wave - 1) * 0.06);
        for (let bi = balls.length - 1; bi >= 0; bi--) {
          const b = balls[bi];
          b.x += b.vx * speedMul * dt;
          b.y += b.vy * speedMul * dt;

          if (b.x < 7) {
            b.x = 7;
            b.vx = Math.abs(b.vx);
          } else if (b.x > W - 7) {
            b.x = W - 7;
            b.vx = -Math.abs(b.vx);
          }
          if (b.y < 7) {
            b.y = 7;
            b.vy = Math.abs(b.vy);
          }

          // Paddle collision
          if (b.vy > 0 && b.y >= H - 28 && b.y <= H - 12 && b.x >= paddleX - 4 && b.x <= paddleX + paddleW + 4) {
            const hitPos = (b.x - (paddleX + paddleW / 2)) / (paddleW / 2);
            const speed = Math.hypot(b.vx, b.vy);
            const angle = hitPos * 1.15;
            b.vx = Math.sin(angle) * speed;
            b.vy = -Math.abs(Math.cos(angle) * speed);
            b.y = H - 29;
          }

          // Brick collision
          for (let ki = bricks.length - 1; ki >= 0; ki--) {
            const br = bricks[ki];
            if (b.x + 7 > br.x && b.x - 7 < br.x + br.w && b.y + 7 > br.y && b.y - 7 < br.y + br.h) {
              b.vy = -b.vy;
              br.hp--;
              score += 15;
              if (br.hp <= 0) {
                if (br.tnt) {
                  score += 40;
                  bricks = bricks.filter((other) => Math.hypot(other.x - br.x, other.y - br.y) > 85);
                } else {
                  bricks.splice(ki, 1);
                }
                if (Math.random() < 0.22) {
                  const r = Math.random();
                  drops.push({
                    x: br.x + br.w / 2,
                    y: br.y + br.h / 2,
                    type: r < 0.45 ? 'multi' : r < 0.8 ? 'wide' : 'life',
                  });
                }
              }
              break;
            }
          }

          if (b.y > H + 12) {
            balls.splice(bi, 1);
          }
        }

        if (balls.length === 0) {
          lives--;
          if (lives <= 0) {
            finish(score);
          } else {
            balls = [{ x: paddleX + paddleW / 2, y: H - 40, vx: 200, vy: -240 }];
          }
        }

        if (bricks.length === 0 && alive) {
          wave++;
          score += 100 * wave;
          buildWave(wave);
          balls = [{ x: paddleX + paddleW / 2, y: H - 40, vx: 210, vy: -250 }];
        }

        setHud({ score, wave, extra: `أرواح: ${lives} · كرات: ${balls.length}` });

        // Draw
        ctx.fillStyle = '#070c18';
        ctx.fillRect(0, 0, W, H);

        bricks.forEach((br) => {
          ctx.fillStyle = br.tnt
            ? '#ef4444'
            : br.hp === 3
            ? '#a855f7'
            : br.hp === 2
            ? '#f59e0b'
            : '#06b6d4';
          ctx.fillRect(br.x, br.y, br.w, br.h);
          if (br.tnt) {
            ctx.fillStyle = '#fff';
            ctx.font = 'bold 10px sans-serif';
            ctx.textAlign = 'center';
            ctx.fillText('TNT', br.x + br.w / 2, br.y + 13);
          }
        });

        drops.forEach((d) => {
          ctx.fillStyle = d.type === 'multi' ? '#10b981' : d.type === 'wide' ? '#38bdf8' : '#f43f5e';
          ctx.beginPath();
          ctx.arc(d.x, d.y, 8, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#020617';
          ctx.font = 'bold 10px sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(d.type === 'multi' ? '×3' : d.type === 'wide' ? '↔' : '♥', d.x, d.y + 3);
        });

        ctx.fillStyle = '#22d3ee';
        ctx.fillRect(paddleX, H - 24, paddleW, 12);

        ctx.fillStyle = '#f8fafc';
        balls.forEach((b) => {
          ctx.beginPath();
          ctx.arc(b.x, b.y, 7, 0, Math.PI * 2);
          ctx.fill();
        });

        if (alive) rafId = requestAnimationFrame(loop);
      };

      rafId = requestAnimationFrame(loop);
      return () => {
        alive = false;
        cancelAnimationFrame(rafId);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        canvas.removeEventListener('pointermove', onMove);
      };
    }

    // =================== 3. SPACE SHOOTER INFINITY ===================
    if (gameId === 'space') {
      let playerX = W / 2;
      let playerY = H - 44;
      let hp = 3 + upg.spaceGuns;
      let gunLevel = 1 + upg.spaceGuns; // 1..4
      let rapidTimer = 0;
      let wave = 1;
      let score = 0;
      let fireAcc = 0;
      let spawnAcc = 0;
      let spawnedInWave = 0;
      const waveTarget = () => 8 + wave * 3;

      interface Bullet { x: number; y: number; vx: number; vy: number; enemy?: boolean; }
      interface Enemy { x: number; y: number; vx: number; vy: number; hp: number; maxHp: number; r: number; boss?: boolean; shootAcc: number; }
      interface Power { x: number; y: number; kind: 'gun' | 'heal' | 'rapid'; }

      const bullets: Bullet[] = [];
      const enemies: Enemy[] = [];
      const powers: Power[] = [];
      const stars = Array.from({ length: 45 }, () => ({
        x: Math.random() * W,
        y: Math.random() * H,
        s: 1 + Math.random() * 2,
      }));

      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === 'ArrowLeft' || e.key === 'a') inputRef.current.left = true;
        if (e.key === 'ArrowRight' || e.key === 'd') inputRef.current.right = true;
        if (e.key === 'ArrowUp' || e.key === 'w') inputRef.current.up = true;
        if (e.key === 'ArrowDown' || e.key === 's') inputRef.current.down = true;
      };
      const onKeyUp = (e: KeyboardEvent) => {
        if (e.key === 'ArrowLeft' || e.key === 'a') inputRef.current.left = false;
        if (e.key === 'ArrowRight' || e.key === 'd') inputRef.current.right = false;
        if (e.key === 'ArrowUp' || e.key === 'w') inputRef.current.up = false;
        if (e.key === 'ArrowDown' || e.key === 's') inputRef.current.down = false;
      };
      const onMove = (e: PointerEvent) => {
        const rect = canvas.getBoundingClientRect();
        playerX = Math.max(20, Math.min(W - 20, ((e.clientX - rect.left) / rect.width) * W));
        playerY = Math.max(80, Math.min(H - 22, ((e.clientY - rect.top) / rect.height) * H));
      };
      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      canvas.addEventListener('pointermove', onMove);

      const loop = (now: number) => {
        const dt = Math.min(0.03, (now - lastTime) / 1000);
        lastTime = now;

        const spd = 290;
        if (inputRef.current.left) playerX = Math.max(20, playerX - spd * dt);
        if (inputRef.current.right) playerX = Math.min(W - 20, playerX + spd * dt);
        if (inputRef.current.up) playerY = Math.max(80, playerY - spd * dt);
        if (inputRef.current.down) playerY = Math.min(H - 22, playerY + spd * dt);

        if (rapidTimer > 0) rapidTimer -= dt;

        // Auto fire
        fireAcc += dt;
        const rate = rapidTimer > 0 ? 0.09 : 0.17;
        if (fireAcc >= rate) {
          fireAcc = 0;
          if (gunLevel === 1) {
            bullets.push({ x: playerX, y: playerY - 14, vx: 0, vy: -460 });
          } else if (gunLevel === 2) {
            bullets.push({ x: playerX - 8, y: playerY - 12, vx: 0, vy: -460 });
            bullets.push({ x: playerX + 8, y: playerY - 12, vx: 0, vy: -460 });
          } else if (gunLevel === 3) {
            bullets.push({ x: playerX, y: playerY - 14, vx: 0, vy: -480 });
            bullets.push({ x: playerX - 10, y: playerY - 10, vx: -65, vy: -450 });
            bullets.push({ x: playerX + 10, y: playerY - 10, vx: 65, vy: -450 });
          } else {
            bullets.push({ x: playerX - 6, y: playerY - 14, vx: 0, vy: -490 });
            bullets.push({ x: playerX + 6, y: playerY - 14, vx: 0, vy: -490 });
            bullets.push({ x: playerX - 12, y: playerY - 10, vx: -95, vy: -450 });
            bullets.push({ x: playerX + 12, y: playerY - 10, vx: 95, vy: -450 });
          }
        }

        // Spawn enemies
        spawnAcc += dt;
        if (spawnedInWave < waveTarget() && spawnAcc >= Math.max(0.32, 0.9 - wave * 0.05)) {
          spawnAcc = 0;
          spawnedInWave++;
          const isBoss = wave % 5 === 0 && spawnedInWave === waveTarget();
          const eHp = isBoss ? 25 + wave * 4 : 1 + Math.floor(wave / 3);
          enemies.push({
            x: isBoss ? W / 2 : 30 + Math.random() * (W - 60),
            y: -24,
            vx: isBoss ? 85 : (Math.random() - 0.5) * 90,
            vy: isBoss ? 25 : 65 + wave * 9,
            hp: eHp,
            maxHp: eHp,
            r: isBoss ? 34 : 15,
            boss: isBoss,
            shootAcc: 0,
          });
        }

        // Wave progression
        if (spawnedInWave >= waveTarget() && enemies.length === 0) {
          wave++;
          spawnedInWave = 0;
          score += 120;
        }

        // Bullets
        for (let i = bullets.length - 1; i >= 0; i--) {
          const b = bullets[i];
          b.x += b.vx * dt;
          b.y += b.vy * dt;
          if (b.y < -20 || b.y > H + 20) {
            bullets.splice(i, 1);
            continue;
          }
          if (b.enemy) {
            if (Math.hypot(b.x - playerX, b.y - playerY) < 16) {
              bullets.splice(i, 1);
              hp--;
              if (hp <= 0) finish(score);
            }
          } else {
            for (let ei = enemies.length - 1; ei >= 0; ei--) {
              const en = enemies[ei];
              if (Math.hypot(b.x - en.x, b.y - en.y) < en.r + 5) {
                bullets.splice(i, 1);
                en.hp--;
                if (en.hp <= 0) {
                  score += en.boss ? 400 : 25;
                  if (Math.random() < (en.boss ? 1 : 0.16)) {
                    const r = Math.random();
                    powers.push({
                      x: en.x,
                      y: en.y,
                      kind: r < 0.4 ? 'rapid' : r < 0.75 ? 'gun' : 'heal',
                    });
                  }
                  enemies.splice(ei, 1);
                }
                break;
              }
            }
          }
        }

        // Enemies
        for (let ei = enemies.length - 1; ei >= 0; ei--) {
          const en = enemies[ei];
          en.x += en.vx * dt;
          if (en.boss && en.y > 72) en.vy = 0;
          en.y += en.vy * dt;
          if (en.x < en.r || en.x > W - en.r) en.vx = -en.vx;

          en.shootAcc += dt;
          if (en.shootAcc > (en.boss ? 0.75 : 2.1)) {
            en.shootAcc = 0;
            bullets.push({ x: en.x, y: en.y + en.r, vx: 0, vy: 210 + wave * 12, enemy: true });
          }

          if (Math.hypot(en.x - playerX, en.y - playerY) < en.r + 14) {
            enemies.splice(ei, 1);
            hp--;
            if (hp <= 0) finish(score);
          } else if (en.y > H + 30) {
            enemies.splice(ei, 1);
          }
        }

        // Powers
        for (let pi = powers.length - 1; pi >= 0; pi--) {
          const p = powers[pi];
          p.y += 100 * dt;
          if (Math.hypot(p.x - playerX, p.y - playerY) < 22) {
            if (p.kind === 'gun') gunLevel = Math.min(4, gunLevel + 1);
            if (p.kind === 'heal') hp = Math.min(8, hp + 1);
            if (p.kind === 'rapid') rapidTimer = 8;
            powers.splice(pi, 1);
          } else if (p.y > H + 20) {
            powers.splice(pi, 1);
          }
        }

        setHud({ score, wave, extra: `درع: ${Math.max(0, hp)} · سلاح: Lv.${gunLevel}` });

        // Draw
        ctx.fillStyle = '#050814';
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = 'rgba(255,255,255,0.45)';
        stars.forEach((st) => {
          st.y = (st.y + 45 * dt) % H;
          ctx.fillRect(st.x, st.y, st.s, st.s);
        });

        // Player ship
        ctx.fillStyle = '#22d3ee';
        ctx.beginPath();
        ctx.moveTo(playerX, playerY - 16);
        ctx.lineTo(playerX + 14, playerY + 12);
        ctx.lineTo(playerX, playerY + 6);
        ctx.lineTo(playerX - 14, playerY + 12);
        ctx.closePath();
        ctx.fill();

        // Enemies
        enemies.forEach((en) => {
          ctx.fillStyle = en.boss ? '#f43f5e' : '#a855f7';
          ctx.beginPath();
          ctx.arc(en.x, en.y, en.r, 0, Math.PI * 2);
          ctx.fill();
          if (en.maxHp > 1) {
            ctx.fillStyle = 'rgba(0,0,0,0.6)';
            ctx.fillRect(en.x - 18, en.y - en.r - 8, 36, 4);
            ctx.fillStyle = '#10b981';
            ctx.fillRect(en.x - 18, en.y - en.r - 8, (36 * en.hp) / en.maxHp, 4);
          }
        });

        // Powers
        powers.forEach((p) => {
          ctx.fillStyle = p.kind === 'gun' ? '#fbbf24' : p.kind === 'heal' ? '#10b981' : '#38bdf8';
          ctx.beginPath();
          ctx.arc(p.x, p.y, 9, 0, Math.PI * 2);
          ctx.fill();
        });

        // Bullets
        bullets.forEach((b) => {
          ctx.fillStyle = b.enemy ? '#fb7185' : '#67e8f9';
          ctx.fillRect(b.x - 2, b.y - 6, 4, 12);
        });

        if (alive) rafId = requestAnimationFrame(loop);
      };

      rafId = requestAnimationFrame(loop);
      return () => {
        alive = false;
        cancelAnimationFrame(rafId);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        canvas.removeEventListener('pointermove', onMove);
      };
    }

    // =================== 4. CYBER DASH (DINO RUNNER) ===================
    if (gameId === 'dash') {
      const GROUND = H - 56;
      let py = GROUND - 36;
      let vy = 0;
      let jumpsLeft = 2;
      let ducking = false;
      let shield = upg.dashJump > 0 ? 1 : 0;
      let score = 0;
      let dist = 0;
      let obsAcc = 0;

      interface Obs { x: number; y: number; w: number; h: number; orb?: boolean; }
      const obstacles: Obs[] = [];

      const triggerJump = () => {
        if (jumpsLeft > 0) {
          vy = -480;
          jumpsLeft--;
          ducking = false;
        }
      };

      const onKeyDown = (e: KeyboardEvent) => {
        if (e.key === ' ' || e.key === 'ArrowUp' || e.key === 'w') {
          e.preventDefault();
          triggerJump();
        }
        if (e.key === 'ArrowDown' || e.key === 's') {
          e.preventDefault();
          ducking = true;
        }
      };
      const onKeyUp = (e: KeyboardEvent) => {
        if (e.key === 'ArrowDown' || e.key === 's') ducking = false;
      };
      const onPointerDown = () => triggerJump();

      window.addEventListener('keydown', onKeyDown);
      window.addEventListener('keyup', onKeyUp);
      canvas.addEventListener('pointerdown', onPointerDown);

      const loop = (now: number) => {
        const dt = Math.min(0.03, (now - lastTime) / 1000);
        lastTime = now;

        if (inputRef.current.jumpPressed) {
          inputRef.current.jumpPressed = false;
          triggerJump();
        }

        const speed = 260 + Math.min(340, score * 0.25);
        dist += speed * dt;
        score = Math.floor((dist / 16) * (1 + upg.dashJump * 0.2));
        const wave = 1 + Math.floor(score / 250);

        const pH = ducking ? 20 : 36;
        const pW = 28;
        vy += 1350 * dt;
        py += vy * dt;
        if (py >= GROUND - pH) {
          py = GROUND - pH;
          vy = 0;
          jumpsLeft = 2;
        }

        obsAcc += dt;
        if (obsAcc >= Math.max(0.62, 1.35 - wave * 0.08)) {
          obsAcc = 0;
          const r = Math.random();
          if (r < 0.2) {
            obstacles.push({ x: W + 20, y: GROUND - 65, w: 18, h: 18, orb: true });
          } else if (r < 0.5) {
            // Flying drone
            obstacles.push({ x: W + 20, y: GROUND - 56, w: 34, h: 20 });
          } else {
            const h = 26 + Math.floor(Math.random() * 24);
            obstacles.push({ x: W + 20, y: GROUND - h, w: 22 + Math.floor(Math.random() * 16), h });
          }
        }

        for (let i = obstacles.length - 1; i >= 0; i--) {
          const o = obstacles[i];
          o.x -= speed * dt;
          if (64 < o.x + o.w && 64 + pW > o.x && py < o.y + o.h && py + pH > o.y) {
            if (o.orb) {
              shield = Math.min(3, shield + 1);
              score += 30;
              obstacles.splice(i, 1);
              continue;
            } else if (shield > 0) {
              shield--;
              obstacles.splice(i, 1);
              continue;
            } else {
              finish(score);
              break;
            }
          }
          if (o.x + o.w < -20) obstacles.splice(i, 1);
        }

        setHud({ score, wave, extra: `دروع: ${shield}` });

        ctx.fillStyle = '#070c18';
        ctx.fillRect(0, 0, W, H);

        // Ground
        ctx.strokeStyle = '#06b6d4';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, GROUND);
        ctx.lineTo(W, GROUND);
        ctx.stroke();

        // Player
        ctx.fillStyle = shield > 0 ? '#38bdf8' : '#f59e0b';
        ctx.fillRect(64, py, pW, pH);

        // Obstacles
        obstacles.forEach((o) => {
          if (o.orb) {
            ctx.fillStyle = '#10b981';
            ctx.beginPath();
            ctx.arc(o.x + o.w / 2, o.y + o.h / 2, 9, 0, Math.PI * 2);
            ctx.fill();
          } else {
            ctx.fillStyle = '#ef4444';
            ctx.fillRect(o.x, o.y, o.w, o.h);
          }
        });

        if (alive) rafId = requestAnimationFrame(loop);
      };

      rafId = requestAnimationFrame(loop);
      return () => {
        alive = false;
        cancelAnimationFrame(rafId);
        window.removeEventListener('keydown', onKeyDown);
        window.removeEventListener('keyup', onKeyUp);
        canvas.removeEventListener('pointerdown', onPointerDown);
      };
    }

    // =================== 5. CORE DODGE (METEOR STORM) ===================
    let px = W / 2;
    let py = H / 2;
    const coreR = Math.max(7, 12 - upg.dodgeSlow * 1.5);
    let score = 0;
    let timeAcc = 0;
    let spawnAcc = 0;
    let slowTimer = 0;
    const hazards: { x: number; y: number; vx: number; vy: number; r: number; emp?: boolean }[] = [];

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') inputRef.current.left = true;
      if (e.key === 'ArrowRight' || e.key === 'd') inputRef.current.right = true;
      if (e.key === 'ArrowUp' || e.key === 'w') inputRef.current.up = true;
      if (e.key === 'ArrowDown' || e.key === 's') inputRef.current.down = true;
    };
    const onKeyUp = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft' || e.key === 'a') inputRef.current.left = false;
      if (e.key === 'ArrowRight' || e.key === 'd') inputRef.current.right = false;
      if (e.key === 'ArrowUp' || e.key === 'w') inputRef.current.up = false;
      if (e.key === 'ArrowDown' || e.key === 's') inputRef.current.down = false;
    };
    const onMove = (e: PointerEvent) => {
      const rect = canvas.getBoundingClientRect();
      px = Math.max(coreR, Math.min(W - coreR, ((e.clientX - rect.left) / rect.width) * W));
      py = Math.max(coreR, Math.min(H - coreR, ((e.clientY - rect.top) / rect.height) * H));
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    canvas.addEventListener('pointermove', onMove);

    const loop = (now: number) => {
      const dt = Math.min(0.03, (now - lastTime) / 1000);
      lastTime = now;

      const moveSpd = 270;
      if (inputRef.current.left) px = Math.max(coreR, px - moveSpd * dt);
      if (inputRef.current.right) px = Math.min(W - coreR, px + moveSpd * dt);
      if (inputRef.current.up) py = Math.max(coreR, py - moveSpd * dt);
      if (inputRef.current.down) py = Math.min(H - coreR, py + moveSpd * dt);

      if (slowTimer > 0) slowTimer -= dt;
      timeAcc += dt;
      score = Math.floor(timeAcc * 18);
      const wave = 1 + Math.floor(timeAcc / 8);

      spawnAcc += dt;
      const rate = Math.max(0.16, 0.55 - wave * 0.04);
      if (spawnAcc >= rate) {
        spawnAcc = 0;
        const side = Math.floor(Math.random() * 4);
        let sx = 0;
        let sy = 0;
        if (side === 0) { sx = Math.random() * W; sy = -15; }
        else if (side === 1) { sx = W + 15; sy = Math.random() * H; }
        else if (side === 2) { sx = Math.random() * W; sy = H + 15; }
        else { sx = -15; sy = Math.random() * H; }
        const ang = Math.atan2(py - sy, px - sx) + (Math.random() - 0.5) * 0.45;
        const spd = 115 + wave * 18 + Math.random() * 60;
        const isEmp = Math.random() < 0.08 + upg.dodgeSlow * 0.03;
        hazards.push({
          x: sx,
          y: sy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          r: isEmp ? 10 : 7 + Math.random() * 8,
          emp: isEmp,
        });
      }

      const hFactor = slowTimer > 0 ? 0.35 : 1;
      for (let i = hazards.length - 1; i >= 0; i--) {
        const h = hazards[i];
        h.x += h.vx * hFactor * dt;
        h.y += h.vy * hFactor * dt;
        if (Math.hypot(h.x - px, h.y - py) < coreR + h.r) {
          if (h.emp) {
            // Clear nearby hazards & slow time
            slowTimer = 3.5;
            score += 40;
            hazards.splice(0, hazards.length);
            break;
          } else {
            finish(score);
            break;
          }
        }
        if (h.x < -50 || h.x > W + 50 || h.y < -50 || h.y > H + 50) hazards.splice(i, 1);
      }

      setHud({ score, wave, extra: slowTimer > 0 ? 'تبطيء EMP نشط!' : 'تفادَ النيازك الحمراء' });

      ctx.fillStyle = '#070c18';
      ctx.fillRect(0, 0, W, H);

      ctx.fillStyle = slowTimer > 0 ? '#38bdf8' : '#22d3ee';
      ctx.beginPath();
      ctx.arc(px, py, coreR, 0, Math.PI * 2);
      ctx.fill();

      hazards.forEach((h) => {
        ctx.fillStyle = h.emp ? '#10b981' : '#ef4444';
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.r, 0, Math.PI * 2);
        ctx.fill();
      });

      if (alive) rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      canvas.removeEventListener('pointermove', onMove);
    };
  }, [gameId, runKey]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
        <div className="flex items-center gap-4">
          <span>
            السكور:{' '}
            <strong className="tabular-nums text-base" style={{ color: 'var(--primary)' }}>
              {hud.score}
            </strong>
          </span>
          <span>
            المستوى: <strong className="tabular-nums">{hud.wave}</strong>
          </span>
          {hud.extra && <span className="text-amber-400 font-semibold">{hud.extra}</span>}
        </div>
        <span>
          أعلى سكور:{' '}
          <strong className="tabular-nums text-emerald-400">
            {Math.max(hud.score, progress.highScores[gameId] || 0)}
          </strong>
        </span>
      </div>

      <div className="relative rounded-xl overflow-hidden border" style={{ borderColor: 'var(--border-subtle)' }}>
        <canvas
          ref={canvasRef}
          className="w-full max-w-[640px] mx-auto block touch-none select-none bg-[#070c18]"
          style={{ aspectRatio: '16 / 10' }}
        />

        {gameOver && (
          <div className="absolute inset-0 bg-black/80 backdrop-blur-sm flex flex-col items-center justify-center p-4 text-center gap-3">
            <div className="text-xl font-extrabold text-rose-400">انتهت الجولة!</div>
            <div className="text-sm">
              السكور النهائي: <strong className="text-cyan-400 tabular-nums">{hud.score}</strong>
            </div>
            <button
              type="button"
              onClick={() => setRunKey((k) => k + 1)}
              className="flex items-center gap-1.5 px-5 py-2 rounded-xl font-bold text-slate-950 cursor-pointer hover:brightness-110"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              <RotateCcw className="w-4 h-4" />
              <span>العب مرة أخرى</span>
            </button>
          </div>
        )}
      </div>

      {/* Touch / Mouse quick controls */}
      {gameId === 'snake' && (
        <div className="flex items-center justify-center gap-2 pt-1">
          <button type="button" onClick={() => (inputRef.current.dir = 'right')} className="px-4 py-2 rounded-lg border text-xs font-bold hover:bg-white/10 cursor-pointer">يمين</button>
          <button type="button" onClick={() => (inputRef.current.dir = 'up')} className="px-4 py-2 rounded-lg border text-xs font-bold hover:bg-white/10 cursor-pointer">فوق</button>
          <button type="button" onClick={() => (inputRef.current.dir = 'down')} className="px-4 py-2 rounded-lg border text-xs font-bold hover:bg-white/10 cursor-pointer">تحت</button>
          <button type="button" onClick={() => (inputRef.current.dir = 'left')} className="px-4 py-2 rounded-lg border text-xs font-bold hover:bg-white/10 cursor-pointer">يسار</button>
        </div>
      )}

      {gameId === 'dash' && (
        <div className="flex items-center justify-center pt-1">
          <button
            type="button"
            onClick={() => (inputRef.current.jumpPressed = true)}
            className="flex items-center gap-1.5 px-6 py-2 rounded-lg font-bold text-slate-950 cursor-pointer"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <Play className="w-4 h-4" />
            <span>قفز / قفز مزدوج</span>
          </button>
        </div>
      )}
    </div>
  );
}
