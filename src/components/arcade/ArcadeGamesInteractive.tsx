import { useCallback, useEffect, useRef, useState } from 'react';
import { Hammer, RotateCcw, Sparkles, Undo2, Zap } from 'lucide-react';
import type { ArcadeProgress, GameId, TycoonState } from '../../types/arcade';

interface InteractiveProps {
  progress: ArcadeProgress;
  onRecordScore: (gameId: GameId, score: number, baseCoins: number) => void;
  onSpendCoins: (amount: number) => boolean;
  onUpdateTycoon: (tycoon: TycoonState, newBestScore?: number) => void;
}

/* =========================================================
   6. 2048 ENDLESS WITH UNDO & HAMMER
   ========================================================= */
export function Game2048({
  progress,
  onRecordScore,
  onSpendCoins,
}: Omit<InteractiveProps, 'onUpdateTycoon'>) {
  const spawnTile = (g: number[][]): number[][] => {
    const empties: [number, number][] = [];
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        if (g[r][c] === 0) empties.push([r, c]);
      }
    }
    if (!empties.length) return g;
    const [rr, cc] = empties[Math.floor(Math.random() * empties.length)];
    const copy = g.map((row) => [...row]);
    copy[rr][cc] = Math.random() < 0.88 ? 2 : 4;
    return copy;
  };

  const initGrid = () => spawnTile(spawnTile(Array.from({ length: 4 }, () => [0, 0, 0, 0])));

  const [grid, setGrid] = useState<number[][]>(initGrid);
  const [score, setScore] = useState(0);
  const [prevState, setPrevState] = useState<{ grid: number[][]; score: number } | null>(null);
  const [hammerMode, setHammerMode] = useState(false);
  const [over, setOver] = useState(false);

  const canMove = (g: number[][]): boolean => {
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 4; c++) {
        if (g[r][c] === 0) return true;
        if (c < 3 && g[r][c] === g[r][c + 1]) return true;
        if (r < 3 && g[r][c] === g[r + 1][c]) return true;
      }
    }
    return false;
  };

  const slideRow = (row: number[]): { next: number[]; gained: number } => {
    const nums = row.filter((n) => n !== 0);
    let gained = 0;
    const merged: number[] = [];
    for (let i = 0; i < nums.length; i++) {
      if (i + 1 < nums.length && nums[i] === nums[i + 1]) {
        const v = nums[i] * 2;
        merged.push(v);
        gained += v;
        i++;
      } else {
        merged.push(nums[i]);
      }
    }
    while (merged.length < 4) merged.push(0);
    return { next: merged, gained };
  };

  const move = useCallback(
    (dir: 'left' | 'right' | 'up' | 'down') => {
      if (over) return;
      let changed = false;
      let gainedTotal = 0;
      const working = grid.map((r) => [...r]);

      const rotateCW = (m: number[][]) =>
        m[0].map((_, c) => m.map((row) => row[c]).reverse());

      let rotCount = dir === 'left' ? 0 : dir === 'down' ? 1 : dir === 'right' ? 2 : 3;
      let cur = working;
      for (let i = 0; i < rotCount; i++) cur = rotateCW(cur);

      const nextMat = cur.map((row) => {
        const { next, gained } = slideRow(row);
        if (next.some((v, idx) => v !== row[idx])) changed = true;
        gainedTotal += gained;
        return next;
      });

      cur = nextMat;
      for (let i = 0; i < (4 - rotCount) % 4; i++) cur = rotateCW(cur);

      if (!changed) return;
      setPrevState({ grid: grid.map((r) => [...r]), score });
      const withNew = spawnTile(cur);
      const nextScore = score + gainedTotal;
      setGrid(withNew);
      setScore(nextScore);

      if (!canMove(withNew)) {
        setOver(true);
        onRecordScore('g2048', nextScore, Math.max(2, Math.floor(nextScore / 80)));
      }
    },
    [grid, score, over, onRecordScore]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowLeft') { e.preventDefault(); move('left'); }
      if (e.key === 'ArrowRight') { e.preventDefault(); move('right'); }
      if (e.key === 'ArrowUp') { e.preventDefault(); move('up'); }
      if (e.key === 'ArrowDown') { e.preventDefault(); move('down'); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [move]);

  const handleUndo = () => {
    if (!prevState) return;
    if (!onSpendCoins(5)) return;
    setGrid(prevState.grid);
    setScore(prevState.score);
    setPrevState(null);
    setOver(false);
  };

  const handleTileClick = (r: number, c: number) => {
    if (!hammerMode || grid[r][c] === 0) return;
    if (!onSpendCoins(15)) {
      setHammerMode(false);
      return;
    }
    const copy = grid.map((row) => [...row]);
    copy[r][c] = 0;
    setGrid(copy);
    setHammerMode(false);
    setOver(false);
  };

  const tileColor = (v: number) => {
    if (v === 0) return 'rgba(255,255,255,0.04)';
    if (v <= 4) return '#1e293b';
    if (v <= 16) return '#0e7490';
    if (v <= 64) return '#7c3aed';
    if (v <= 256) return '#d97706';
    if (v <= 1024) return '#059669';
    return '#dc2626';
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
        <div>
          السكور: <strong className="tabular-nums text-lg" style={{ color: 'var(--primary)' }}>{score}</strong>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={!prevState}
            onClick={handleUndo}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold hover:bg-white/10 disabled:opacity-40 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <Undo2 className="w-3.5 h-3.5" />
            <span>تراجع (5 عملات)</span>
          </button>
          <button
            type="button"
            onClick={() => setHammerMode((v) => !v)}
            className={`flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
              hammerMode ? 'bg-amber-500 text-slate-950' : 'hover:bg-white/10'
            }`}
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <Hammer className="w-3.5 h-3.5" />
            <span>{hammerMode ? 'اضغط على خانة لكسرها' : 'مطرقة (15 عملة)'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              if (score > 0) onRecordScore('g2048', score, Math.max(1, Math.floor(score / 80)));
              setGrid(initGrid());
              setScore(0);
              setPrevState(null);
              setOver(false);
            }}
            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-xs font-semibold hover:bg-white/10 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>جولة جديدة</span>
          </button>
        </div>
      </div>

      <div
        dir="ltr"
        className="max-w-[360px] mx-auto grid grid-cols-4 gap-2.5 p-3 rounded-2xl border"
        style={{ backgroundColor: '#070c18', borderColor: 'var(--border-subtle)' }}
      >
        {grid.map((row, r) =>
          row.map((val, c) => (
            <button
              key={`${r}-${c}`}
              type="button"
              onClick={() => handleTileClick(r, c)}
              className={`aspect-square rounded-xl flex items-center justify-center font-extrabold tabular-nums transition-all ${
                val >= 1024 ? 'text-base' : 'text-xl'
              } ${hammerMode && val > 0 ? 'ring-2 ring-amber-400 cursor-crosshair' : 'cursor-default'}`}
              style={{ backgroundColor: tileColor(val), color: '#f8fafc' }}
            >
              {val || ''}
            </button>
          ))
        )}
      </div>

      {over && (
        <div className="text-center text-sm font-bold text-rose-400">
          لا توجد حركات متاحة! استخدم المطرقة أو التراجع أو ابدأ جولة جديدة.
        </div>
      )}

      <div className="flex items-center justify-center gap-2">
        <button type="button" onClick={() => move('right')} className="px-4 py-2 rounded-lg border text-xs font-bold hover:bg-white/10 cursor-pointer">يمين</button>
        <button type="button" onClick={() => move('up')} className="px-4 py-2 rounded-lg border text-xs font-bold hover:bg-white/10 cursor-pointer">فوق</button>
        <button type="button" onClick={() => move('down')} className="px-4 py-2 rounded-lg border text-xs font-bold hover:bg-white/10 cursor-pointer">تحت</button>
        <button type="button" onClick={() => move('left')} className="px-4 py-2 rounded-lg border text-xs font-bold hover:bg-white/10 cursor-pointer">يسار</button>
      </div>
      <div className="text-center text-xs" style={{ color: 'var(--text-muted)' }}>
        أعلى سكور: <strong className="text-emerald-400 tabular-nums">{Math.max(score, progress.highScores.g2048 || 0)}</strong>
      </div>
    </div>
  );
}

/* =========================================================
   7. NEON TETRIS
   ========================================================= */
const TETRO_SHAPES = [
  { shape: [[1, 1, 1, 1]], color: '#06b6d4' },
  { shape: [[1, 1], [1, 1]], color: '#fbbf24' },
  { shape: [[0, 1, 0], [1, 1, 1]], color: '#a855f7' },
  { shape: [[1, 0, 0], [1, 1, 1]], color: '#3b82f6' },
  { shape: [[0, 0, 1], [1, 1, 1]], color: '#f97316' },
  { shape: [[0, 1, 1], [1, 1, 0]], color: '#10b981' },
  { shape: [[1, 1, 0], [0, 1, 1]], color: '#ef4444' },
];

export function GameTetris({
  progress,
  onRecordScore,
}: Pick<InteractiveProps, 'progress' | 'onRecordScore'>) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hud, setHud] = useState({ score: 0, lines: 0, level: 1 });
  const [over, setOver] = useState(false);
  const [runKey, setRunKey] = useState(0);
  const ctrlRef = useRef<{ act?: string }>({});
  const recRef = useRef(onRecordScore);
  recRef.current = onRecordScore;

  useEffect(() => {
    setOver(false);
    setHud({ score: 0, lines: 0, level: 1 });
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const COLS = 10;
    const ROWS = 18;
    const CELL = 22;
    canvas.width = COLS * CELL;
    canvas.height = ROWS * CELL;

    const board: (string | null)[][] = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
    const randPiece = () => {
      const p = TETRO_SHAPES[Math.floor(Math.random() * TETRO_SHAPES.length)];
      return { shape: p.shape.map((r) => [...r]), color: p.color, x: 3, y: 0 };
    };

    let cur = randPiece();
    let score = 0;
    let lines = 0;
    let alive = true;
    let dropAcc = 0;
    let last = performance.now();

    const collides = (shape: number[][], ox: number, oy: number) => {
      for (let r = 0; r < shape.length; r++) {
        for (let c = 0; c < shape[r].length; c++) {
          if (!shape[r][c]) continue;
          const nx = ox + c;
          const ny = oy + r;
          if (nx < 0 || nx >= COLS || ny >= ROWS) return true;
          if (ny >= 0 && board[ny][nx]) return true;
        }
      }
      return false;
    };

    const rotate = () => {
      const rotated = cur.shape[0].map((_, c) => cur.shape.map((r) => r[c]).reverse());
      if (!collides(rotated, cur.x, cur.y)) cur.shape = rotated;
    };

    const lockPiece = () => {
      for (let r = 0; r < cur.shape.length; r++) {
        for (let c = 0; c < cur.shape[r].length; c++) {
          if (cur.shape[r][c] && cur.y + r >= 0) {
            board[cur.y + r][cur.x + c] = cur.color;
          }
        }
      }
      let cleared = 0;
      for (let r = ROWS - 1; r >= 0; r--) {
        if (board[r].every((cell) => cell !== null)) {
          board.splice(r, 1);
          board.unshift(Array(COLS).fill(null));
          cleared++;
          r++;
        }
      }
      if (cleared > 0) {
        lines += cleared;
        score += [0, 100, 300, 550, 900][cleared] || cleared * 250;
      } else {
        score += 10;
      }
      cur = randPiece();
      if (collides(cur.shape, cur.x, cur.y)) {
        alive = false;
        setOver(true);
        recRef.current('tetris', score, Math.max(2, Math.floor(score / 40)));
      }
      setHud({ score, lines, level: 1 + Math.floor(lines / 8) });
    };

    const stepDown = () => {
      if (!collides(cur.shape, cur.x, cur.y + 1)) cur.y++;
      else lockPiece();
    };

    const hardDrop = () => {
      while (!collides(cur.shape, cur.x, cur.y + 1)) cur.y++;
      lockPiece();
    };

    const onKey = (e: KeyboardEvent) => {
      if (!alive) return;
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (e.key === 'ArrowLeft' && !collides(cur.shape, cur.x - 1, cur.y)) cur.x--;
      if (e.key === 'ArrowRight' && !collides(cur.shape, cur.x + 1, cur.y)) cur.x++;
      if (e.key === 'ArrowUp') rotate();
      if (e.key === 'ArrowDown') stepDown();
      if (e.key === ' ') hardDrop();
    };
    window.addEventListener('keydown', onKey);

    let rafId = 0;
    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;

      if (ctrlRef.current.act) {
        const a = ctrlRef.current.act;
        ctrlRef.current.act = undefined;
        if (a === 'left' && !collides(cur.shape, cur.x - 1, cur.y)) cur.x--;
        if (a === 'right' && !collides(cur.shape, cur.x + 1, cur.y)) cur.x++;
        if (a === 'rot') rotate();
        if (a === 'down') stepDown();
        if (a === 'drop') hardDrop();
      }

      const level = 1 + Math.floor(lines / 8);
      const speed = Math.max(0.14, 0.68 - (level - 1) * 0.06);
      dropAcc += dt;
      if (dropAcc >= speed && alive) {
        dropAcc = 0;
        stepDown();
      }

      // Draw
      ctx.fillStyle = '#070c18';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          if (board[r][c]) {
            ctx.fillStyle = board[r][c]!;
            ctx.fillRect(c * CELL + 1, r * CELL + 1, CELL - 2, CELL - 2);
          } else {
            ctx.strokeStyle = 'rgba(255,255,255,0.03)';
            ctx.strokeRect(c * CELL, r * CELL, CELL, CELL);
          }
        }
      }

      // Ghost drop
      let gy = cur.y;
      while (!collides(cur.shape, cur.x, gy + 1)) gy++;
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      cur.shape.forEach((row, r) =>
        row.forEach((v, c) => {
          if (v) ctx.fillRect((cur.x + c) * CELL + 2, (gy + r) * CELL + 2, CELL - 4, CELL - 4);
        })
      );

      // Active piece
      ctx.fillStyle = cur.color;
      cur.shape.forEach((row, r) =>
        row.forEach((v, c) => {
          if (v) ctx.fillRect((cur.x + c) * CELL + 1, (cur.y + r) * CELL + 1, CELL - 2, CELL - 2);
        })
      );

      if (alive) rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      alive = false;
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKey);
    };
  }, [runKey]);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
        <div className="flex items-center gap-4">
          <span>السكور: <strong className="tabular-nums text-base" style={{ color: 'var(--primary)' }}>{hud.score}</strong></span>
          <span>السطور: <strong className="tabular-nums">{hud.lines}</strong></span>
          <span>المستوى: <strong className="tabular-nums">{hud.level}</strong></span>
        </div>
        <span>أعلى سكور: <strong className="tabular-nums text-emerald-400">{Math.max(hud.score, progress.highScores.tetris || 0)}</strong></span>
      </div>

      <div className="relative flex justify-center">
        <canvas
          ref={canvasRef}
          className="rounded-xl border bg-[#070c18]"
          style={{ borderColor: 'var(--border-subtle)' }}
        />
        {over && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 rounded-xl gap-3">
            <div className="text-xl font-bold text-rose-400">امتلأت الشاشة!</div>
            <button
              type="button"
              onClick={() => setRunKey((k) => k + 1)}
              className="flex items-center gap-1.5 px-5 py-2 rounded-xl font-bold text-slate-950 cursor-pointer"
              style={{ backgroundColor: 'var(--primary)' }}
            >
              <RotateCcw className="w-4 h-4" />
              <span>العب مجدداً</span>
            </button>
          </div>
        )}
      </div>

      <div dir="ltr" className="flex items-center justify-center gap-2">
        <button type="button" onClick={() => (ctrlRef.current.act = 'left')} className="px-3 py-2 rounded-lg border text-xs font-bold hover:bg-white/10 cursor-pointer">◀</button>
        <button type="button" onClick={() => (ctrlRef.current.act = 'rot')} className="px-3 py-2 rounded-lg border text-xs font-bold hover:bg-white/10 cursor-pointer">تدوير ↻</button>
        <button type="button" onClick={() => (ctrlRef.current.act = 'down')} className="px-3 py-2 rounded-lg border text-xs font-bold hover:bg-white/10 cursor-pointer">▼</button>
        <button type="button" onClick={() => (ctrlRef.current.act = 'right')} className="px-3 py-2 rounded-lg border text-xs font-bold hover:bg-white/10 cursor-pointer">▶</button>
        <button type="button" onClick={() => (ctrlRef.current.act = 'drop')} className="px-3 py-2 rounded-lg font-bold text-xs text-slate-950 cursor-pointer" style={{ backgroundColor: 'var(--primary)' }}>إسقاط</button>
      </div>
    </div>
  );
}

/* =========================================================
   8. VIRUS HUNTER (WHACK-A-MALWARE)
   ========================================================= */
type CellMole = 'empty' | 'virus' | 'gold' | 'clock' | 'sys';

export function GameVirusHunter({
  progress,
  onRecordScore,
}: Pick<InteractiveProps, 'progress' | 'onRecordScore'>) {
  const baseTime = 24 + progress.upgrades.virusTime * 4;
  const [cells, setCells] = useState<CellMole[]>(Array(16).fill('empty'));
  const [score, setScore] = useState(0);
  const [combo, setCombo] = useState(1);
  const [timeLeft, setTimeLeft] = useState(baseTime);
  const [running, setRunning] = useState(true);
  const scoreRef = useRef(0);
  scoreRef.current = score;

  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          onRecordScore('virus', scoreRef.current, Math.max(2, Math.floor(scoreRef.current / 35)));
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(t);
  }, [running, onRecordScore]);

  useEffect(() => {
    if (!running) return;
    const speedMs = Math.max(360, 780 - Math.floor(score / 80) * 35);
    const spawner = setInterval(() => {
      setCells(() => {
        const next: CellMole[] = Array(16).fill('empty');
        const count = 2 + Math.floor(Math.random() * 2);
        for (let i = 0; i < count; i++) {
          const idx = Math.floor(Math.random() * 16);
          const r = Math.random();
          next[idx] = r < 0.14 ? 'sys' : r < 0.25 ? 'gold' : r < 0.33 ? 'clock' : 'virus';
        }
        return next;
      });
    }, speedMs);
    return () => clearInterval(spawner);
  }, [running, score]);

  const hit = (idx: number) => {
    if (!running) return;
    const kind = cells[idx];
    if (kind === 'empty') {
      setCombo(1);
      return;
    }
    setCells((prev) => prev.map((c, i) => (i === idx ? 'empty' : c)));
    if (kind === 'sys') {
      setCombo(1);
      setTimeLeft((t) => Math.max(0, t - 4));
      setScore((s) => Math.max(0, s - 30));
    } else if (kind === 'clock') {
      setTimeLeft((t) => t + 3);
      setScore((s) => s + 15);
    } else {
      const pts = (kind === 'gold' ? 40 : 15) * combo;
      setScore((s) => s + pts);
      setCombo((c) => Math.min(5, c + 1));
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
        <div className="flex items-center gap-4">
          <span>السكور: <strong className="tabular-nums text-lg" style={{ color: 'var(--primary)' }}>{score}</strong></span>
          <span>الوقت: <strong className={`tabular-nums ${timeLeft <= 6 ? 'text-rose-400' : 'text-emerald-400'}`}>{timeLeft}ث</strong></span>
          <span className="text-amber-400 font-bold">كومبو ×{combo}</span>
        </div>
        <span>أعلى سكور: <strong className="tabular-nums text-emerald-400">{Math.max(score, progress.highScores.virus || 0)}</strong></span>
      </div>

      <div className="max-w-[380px] mx-auto grid grid-cols-4 gap-2.5">
        {cells.map((c, i) => (
          <button
            key={i}
            type="button"
            onClick={() => hit(i)}
            className="aspect-square rounded-xl border flex flex-col items-center justify-center text-2xl font-bold transition-transform active:scale-90 cursor-pointer"
            style={{
              backgroundColor:
                c === 'virus'
                  ? 'rgba(239,68,68,0.2)'
                  : c === 'gold'
                  ? 'rgba(245,158,11,0.22)'
                  : c === 'clock'
                  ? 'rgba(6,182,212,0.2)'
                  : c === 'sys'
                  ? 'rgba(148,163,184,0.2)'
                  : 'var(--bg-input)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <span>
              {c === 'virus' ? '🦠' : c === 'gold' ? '👾' : c === 'clock' ? '⏱️' : c === 'sys' ? '🛡️' : ''}
            </span>
            {c === 'sys' && <span className="text-[10px] text-rose-300">لا تضغط!</span>}
          </button>
        ))}
      </div>

      {!running && (
        <div className="text-center space-y-2">
          <div className="text-sm font-bold text-amber-400">انتهى الوقت! السكور: {score}</div>
          <button
            type="button"
            onClick={() => {
              setScore(0);
              setCombo(1);
              setTimeLeft(baseTime);
              setRunning(true);
            }}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl font-bold text-slate-950 cursor-pointer"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <RotateCcw className="w-4 h-4" />
            <span>جولة جديدة</span>
          </button>
        </div>
      )}
    </div>
  );
}

/* =========================================================
   9. CIRCUIT MEMORY (SIMON SEQUENCE)
   ========================================================= */
const PADS = [
  { id: 0, label: 'CPU', color: '#ef4444' },
  { id: 1, label: 'RAM', color: '#06b6d4' },
  { id: 2, label: 'GPU', color: '#10b981' },
  { id: 3, label: 'SSD', color: '#f59e0b' },
];

export function GameMemory({
  progress,
  onRecordScore,
}: Pick<InteractiveProps, 'progress' | 'onRecordScore'>) {
  const [seq, setSeq] = useState<number[]>([]);
  const [userIdx, setUserIdx] = useState(0);
  const [lit, setLit] = useState<number | null>(null);
  const [showing, setShowing] = useState(false);
  const [lives, setLives] = useState(3);
  const [score, setScore] = useState(0);
  const [over, setOver] = useState(false);

  const playSequence = useCallback((targetSeq: number[]) => {
    setShowing(true);
    targetSeq.forEach((pad, idx) => {
      setTimeout(() => setLit(pad), idx * 550 + 200);
      setTimeout(() => setLit(null), idx * 550 + 480);
    });
    setTimeout(() => setShowing(false), targetSeq.length * 550 + 250);
  }, []);

  const startRound = useCallback(() => {
    const first = [Math.floor(Math.random() * 4)];
    setSeq(first);
    setUserIdx(0);
    setLives(3);
    setScore(0);
    setOver(false);
    playSequence(first);
  }, [playSequence]);

  useEffect(() => {
    startRound();
  }, [startRound]);

  const pressPad = (id: number) => {
    if (showing || over) return;
    setLit(id);
    setTimeout(() => setLit(null), 180);

    if (seq[userIdx] === id) {
      const nextIdx = userIdx + 1;
      if (nextIdx === seq.length) {
        const gained = seq.length * 25;
        setScore((s) => s + gained);
        const expanded = [...seq, Math.floor(Math.random() * 4)];
        setSeq(expanded);
        setUserIdx(0);
        setTimeout(() => playSequence(expanded), 450);
      } else {
        setUserIdx(nextIdx);
      }
    } else {
      const rem = lives - 1;
      setLives(rem);
      if (rem <= 0) {
        setOver(true);
        onRecordScore('memory', score, Math.max(2, Math.floor(score / 30)));
      } else {
        setUserIdx(0);
        setTimeout(() => playSequence(seq), 350);
      }
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs sm:text-sm">
        <div className="flex items-center gap-4">
          <span>السكور: <strong className="tabular-nums text-lg" style={{ color: 'var(--primary)' }}>{score}</strong></span>
          <span>طول التسلسل: <strong className="tabular-nums">{seq.length}</strong></span>
          <span className="text-rose-400 font-bold">القلوب: {'♥'.repeat(Math.max(0, lives))}</span>
        </div>
        <span>أعلى سكور: <strong className="tabular-nums text-emerald-400">{Math.max(score, progress.highScores.memory || 0)}</strong></span>
      </div>

      <div className="max-w-[320px] mx-auto grid grid-cols-2 gap-3">
        {PADS.map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => pressPad(p.id)}
            className="aspect-square rounded-2xl border-2 font-extrabold text-lg transition-all cursor-pointer"
            style={{
              backgroundColor: lit === p.id ? p.color : 'var(--bg-input)',
              borderColor: p.color,
              color: lit === p.id ? '#020617' : p.color,
              transform: lit === p.id ? 'scale(1.04)' : 'scale(1)',
            }}
          >
            {p.label}
          </button>
        ))}
      </div>

      <div className="text-center text-xs" style={{ color: 'var(--text-muted)' }}>
        {showing ? 'راقب الترتيب جيداً...' : over ? 'انتهت المحاولات!' : `دورك الآن (${userIdx}/${seq.length})`}
      </div>

      {over && (
        <div className="text-center">
          <button
            type="button"
            onClick={startRound}
            className="inline-flex items-center gap-1.5 px-5 py-2 rounded-xl font-bold text-slate-950 cursor-pointer"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <RotateCcw className="w-4 h-4" />
            <span>جولة جديدة</span>
          </button>
        </div>
      )}
    </div>
  );
}

/* =========================================================
   10. ELGENIUS REPAIR TYCOON (ENDLESS IDLE CLICKER)
   ========================================================= */
export function GameTycoon({
  progress,
  onUpdateTycoon,
}: Pick<InteractiveProps, 'progress' | 'onUpdateTycoon'>) {
  const [tycoon, setTycoon] = useState<TycoonState>(progress.tycoon);
  const [rushTimer, setRushTimer] = useState(0);

  const tycoonRef = useRef(tycoon);
  tycoonRef.current = tycoon;
  const updateRef = useRef(onUpdateTycoon);
  updateRef.current = onUpdateTycoon;

  const prestigeMult = 1 + tycoon.prestigeLevel * 1.5;
  const perSecond =
    (tycoon.techs * 4 +
      tycoon.solderStations * 18 +
      tycoon.nvmeLabs * 75 +
      tycoon.serverFarms * 320) *
    prestigeMult *
    (rushTimer > 0 ? 3 : 1);
  const perClick = tycoon.clickLevel * 5 * prestigeMult * (rushTimer > 0 ? 3 : 1);

  useEffect(() => {
    const iv = setInterval(() => {
      const t = tycoonRef.current;
      const pMult = 1 + t.prestigeLevel * 1.5;
      const incomeSec =
        (t.techs * 4 +
          t.solderStations * 18 +
          t.nvmeLabs * 75 +
          t.serverFarms * 320) *
        pMult;
      if (incomeSec > 0) {
        const next: TycoonState = {
          ...t,
          money: t.money + incomeSec,
          totalEarned: t.totalEarned + incomeSec,
        };
        setTycoon(next);
        updateRef.current(next, Math.floor(next.totalEarned));
      }
      setRushTimer((r) => Math.max(0, r - 1));
    }, 1000);
    return () => clearInterval(iv);
  }, []);

  const fixDevice = () => {
    const next: TycoonState = {
      ...tycoon,
      money: tycoon.money + perClick,
      totalEarned: tycoon.totalEarned + perClick,
    };
    if (rushTimer === 0 && Math.random() < 0.04) {
      setRushTimer(10);
    }
    setTycoon(next);
    updateRef.current(next, Math.floor(next.totalEarned));
  };

  const buy = (
    field: 'clickLevel' | 'techs' | 'solderStations' | 'nvmeLabs' | 'serverFarms',
    cost: number
  ) => {
    if (tycoon.money < cost) return;
    const next: TycoonState = {
      ...tycoon,
      money: tycoon.money - cost,
      [field]: tycoon[field] + 1,
    };
    setTycoon(next);
    updateRef.current(next, Math.floor(next.totalEarned));
  };

  const prestigeCost = 15000 * Math.pow(3, tycoon.prestigeLevel);
  const handlePrestige = () => {
    if (tycoon.money < prestigeCost) return;
    const next: TycoonState = {
      money: 0,
      totalEarned: tycoon.totalEarned,
      clickLevel: 1,
      techs: 0,
      solderStations: 0,
      nvmeLabs: 0,
      serverFarms: 0,
      prestigeLevel: tycoon.prestigeLevel + 1,
    };
    setTycoon(next);
    updateRef.current(next, Math.floor(next.totalEarned));
  };

  const upgrades = [
    {
      field: 'clickLevel' as const,
      name: 'تطوير عدة المفكات',
      desc: `مستوى ${tycoon.clickLevel} (+5$/ضغطة)`,
      cost: Math.floor(30 * Math.pow(1.45, tycoon.clickLevel - 1)),
    },
    {
      field: 'techs' as const,
      name: 'تعيين فني صيانة',
      desc: `العدد: ${tycoon.techs} (+4$/ث لكل فني)`,
      cost: Math.floor(60 * Math.pow(1.35, tycoon.techs)),
    },
    {
      field: 'solderStations' as const,
      name: 'محطة لحام BGA',
      desc: `العدد: ${tycoon.solderStations} (+18$/ث لكل محطة)`,
      cost: Math.floor(320 * Math.pow(1.38, tycoon.solderStations)),
    },
    {
      field: 'nvmeLabs' as const,
      name: 'معمل استعادة البيانات',
      desc: `العدد: ${tycoon.nvmeLabs} (+75$/ث لكل معمل)`,
      cost: Math.floor(1400 * Math.pow(1.4, tycoon.nvmeLabs)),
    },
    {
      field: 'serverFarms' as const,
      name: 'تعاقد صيانة شركات',
      desc: `العدد: ${tycoon.serverFarms} (+320$/ث لكل عقد)`,
      cost: Math.floor(6500 * Math.pow(1.42, tycoon.serverFarms)),
    },
  ];

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}>
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>رأس مال الإمبراطورية</div>
          <div className="text-xl font-extrabold tabular-nums text-emerald-400">
            ${Math.floor(tycoon.money).toLocaleString('en-US')}
          </div>
        </div>
        <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}>
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>الدخل التلقائي</div>
          <div className="text-xl font-extrabold tabular-nums" style={{ color: 'var(--primary)' }}>
            ${Math.floor(perSecond).toLocaleString('en-US')}/ث
          </div>
        </div>
        <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}>
          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>فروع ومضاعف الشهرة</div>
          <div className="text-xl font-extrabold tabular-nums text-amber-400">
            ×{prestigeMult.toFixed(1)} (فرع {tycoon.prestigeLevel + 1})
          </div>
        </div>
      </div>

      <button
        type="button"
        onClick={fixDevice}
        className="w-full py-5 rounded-2xl font-extrabold text-lg text-slate-950 flex items-center justify-center gap-2 transition-transform active:scale-98 cursor-pointer hover:brightness-110"
        style={{ backgroundColor: rushTimer > 0 ? '#fbbf24' : 'var(--primary)' }}
      >
        <Zap className="w-6 h-6" />
        <span>
          إصلاح جهاز الآن (+${Math.floor(perClick).toLocaleString('en-US')})
          {rushTimer > 0 ? ` — مضاعف VIP ×3 (${rushTimer}ث)` : ''}
        </span>
      </button>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {upgrades.map((u) => {
          const affordable = tycoon.money >= u.cost;
          return (
            <button
              key={u.field}
              type="button"
              disabled={!affordable}
              onClick={() => buy(u.field, u.cost)}
              className="p-3 rounded-xl border text-right flex items-center justify-between gap-2 transition-colors disabled:opacity-45 hover:bg-white/5 cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-input)' }}
            >
              <div>
                <div className="font-bold text-sm">{u.name}</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>{u.desc}</div>
              </div>
              <div className="text-xs font-extrabold tabular-nums text-emerald-400 shrink-0">
                ${u.cost.toLocaleString('en-US')}
              </div>
            </button>
          );
        })}

        <button
          type="button"
          disabled={tycoon.money < prestigeCost}
          onClick={handlePrestige}
          className="p-3 rounded-xl border text-right flex items-center justify-between gap-2 disabled:opacity-45 hover:bg-amber-500/10 cursor-pointer"
          style={{ borderColor: 'rgba(245,158,11,0.5)', backgroundColor: 'rgba(245,158,11,0.08)' }}
        >
          <div>
            <div className="font-bold text-sm flex items-center gap-1 text-amber-400">
              <Sparkles className="w-4 h-4" />
              <span>فتح فرع جديد (Prestige)</span>
            </div>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
              يزيد مضاعف الأرباح الدائم +1.5×
            </div>
          </div>
          <div className="text-xs font-extrabold tabular-nums text-amber-400 shrink-0">
            ${prestigeCost.toLocaleString('en-US')}
          </div>
        </button>
      </div>
    </div>
  );
}
