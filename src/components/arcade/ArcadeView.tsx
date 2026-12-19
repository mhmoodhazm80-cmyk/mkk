import { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  Coins,
  EyeOff,
  Gamepad2,
  Play,
  ShoppingBag,
  Trophy,
  X,
} from 'lucide-react';
import type { ArcadeProgress, GameId, TycoonState } from '../../types/arcade';
import {
  GAMES_META,
  getUpgradeCost,
  loadArcade,
  saveArcade,
  UPGRADE_DEFS,
} from '../../utils/arcadeStorage';
import { ArcadeCanvasGame } from './ArcadeGamesCanvas';
import {
  Game2048,
  GameMemory,
  GameTetris,
  GameTycoon,
  GameVirusHunter,
} from './ArcadeGamesInteractive';

interface ArcadeViewProps {
  onExitAndHide: () => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function ArcadeView({ onExitAndHide, onNotify }: ArcadeViewProps) {
  const [progress, setProgress] = useState<ArcadeProgress>(() => loadArcade());
  const [activeGame, setActiveGame] = useState<GameId | null>(null);
  const [shopOpen, setShopOpen] = useState(false);

  // Panic hide on Escape when on the hub
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !activeGame && !shopOpen) {
        onExitAndHide();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [activeGame, shopOpen, onExitAndHide]);

  const updateProgress = useCallback(
    (updater: (prev: ArcadeProgress) => ArcadeProgress) => {
      setProgress((prev) => {
        const next = updater(prev);
        saveArcade(next);
        return next;
      });
    },
    []
  );

  const handleRecordScore = useCallback(
    (gameId: GameId, score: number, baseCoins: number) => {
      updateProgress((prev) => {
        const mult = 1 + prev.upgrades.coinBoost * 0.25;
        const coinsEarned = Math.max(1, Math.round(baseCoins * mult));
        const prevBest = prev.highScores[gameId] || 0;
        const isNewBest = score > prevBest;
        if (isNewBest && score > 0) {
          onNotify('success', `رقم قياسي جديد (${score})! ربحت +${coinsEarned} عملة`);
        } else if (score > 0) {
          onNotify('success', `انتهت الجولة — ربحت +${coinsEarned} عملة`);
        }
        return {
          ...prev,
          coins: prev.coins + coinsEarned,
          highScores: {
            ...prev.highScores,
            [gameId]: Math.max(prevBest, score),
          },
          gamesPlayed: {
            ...prev.gamesPlayed,
            [gameId]: (prev.gamesPlayed[gameId] || 0) + 1,
          },
        };
      });
    },
    [updateProgress, onNotify]
  );

  const handleSpendCoins = useCallback(
    (amount: number): boolean => {
      if (progress.coins < amount) {
        onNotify('error', `رصيد العملات غير كافٍ (المطلوب ${amount} عملة)`);
        return false;
      }
      updateProgress((prev) => ({
        ...prev,
        coins: prev.coins - amount,
      }));
      return true;
    },
    [progress.coins, updateProgress, onNotify]
  );

  const handleUpdateTycoon = useCallback(
    (tycoon: TycoonState, newBestScore?: number) => {
      updateProgress((prev) => ({
        ...prev,
        tycoon,
        highScores: {
          ...prev.highScores,
          tycoon: Math.max(prev.highScores.tycoon || 0, newBestScore || 0),
        },
      }));
    },
    [updateProgress]
  );

  const handleBuyUpgrade = (key: keyof ArcadeProgress['upgrades']) => {
    const def = UPGRADE_DEFS.find((d) => d.key === key);
    if (!def) return;
    const curLevel = progress.upgrades[key] || 0;
    if (curLevel >= def.maxLevel) return;
    const cost = getUpgradeCost(def, curLevel);
    if (progress.coins < cost) {
      onNotify('error', `تحتاج إلى ${cost} عملة لترقية "${def.title}"`);
      return;
    }
    updateProgress((prev) => ({
      ...prev,
      coins: prev.coins - cost,
      upgrades: {
        ...prev.upgrades,
        [key]: curLevel + 1,
      },
    }));
    onNotify('success', `تمت ترقية "${def.title}" إلى المستوى ${curLevel + 1}`);
  };

  const totalScoreSum = Object.values(progress.highScores).reduce(
    (s, v) => s + (Number(v) || 0),
    0
  );

  const activeMeta = activeGame
    ? GAMES_META.find((g) => g.id === activeGame) || null
    : null;

  return (
    <div className="space-y-5">
      {/* Header Bar */}
      <div
        className="rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-4"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center gap-3">
          <div
            className="w-11 h-11 rounded-xl flex items-center justify-center text-slate-950 shrink-0"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <Gamepad2 className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold">
              صالة الألعاب السرية — Elgenius Arcade
            </h1>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              10 ألعاب لا نهائية بترقيات وأعلى سكور — محفوظة أوفلاين
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-bold"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
          >
            <Coins className="w-4 h-4 text-amber-400" />
            <span className="tabular-nums text-amber-400">{progress.coins}</span>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>عملة</span>
          </div>

          <div
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl border text-xs sm:text-sm font-bold"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
          >
            <Trophy className="w-4 h-4 text-emerald-400" />
            <span className="tabular-nums text-emerald-400">
              {totalScoreSum.toLocaleString('en-US')}
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShopOpen(true)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 cursor-pointer"
          >
            <ShoppingBag className="w-4 h-4" />
            <span>متجر التطويرات</span>
          </button>

          <button
            type="button"
            onClick={onExitAndHide}
            title="إخفاء الصالة والعودة فوراً إلى لوحة التحكم (ESC)"
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold bg-rose-500/20 text-rose-300 border border-rose-500/40 hover:bg-rose-500/30 cursor-pointer"
          >
            <EyeOff className="w-4 h-4" />
            <span>إخفاء سريع</span>
          </button>
        </div>
      </div>

      {/* Active Game Runner OR 10-Games Grid */}
      {activeGame && activeMeta ? (
        <div
          className="rounded-2xl border p-4 sm:p-5 space-y-4"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-3 border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => setActiveGame(null)}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold hover:bg-white/10 cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <ArrowRight className="w-4 h-4" />
                <span>كل الألعاب</span>
              </button>
              <div>
                <h2 className="text-base sm:text-lg font-extrabold">{activeMeta.title}</h2>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  التحكم: {activeMeta.controlsHint}
                </p>
              </div>
            </div>
          </div>

          {(activeGame === 'snake' ||
            activeGame === 'bricks' ||
            activeGame === 'space' ||
            activeGame === 'dash' ||
            activeGame === 'dodge') && (
            <ArcadeCanvasGame
              gameId={activeGame}
              progress={progress}
              onRecordScore={handleRecordScore}
            />
          )}

          {activeGame === 'g2048' && (
            <Game2048
              progress={progress}
              onRecordScore={handleRecordScore}
              onSpendCoins={handleSpendCoins}
            />
          )}

          {activeGame === 'tetris' && (
            <GameTetris progress={progress} onRecordScore={handleRecordScore} />
          )}

          {activeGame === 'virus' && (
            <GameVirusHunter progress={progress} onRecordScore={handleRecordScore} />
          )}

          {activeGame === 'memory' && (
            <GameMemory progress={progress} onRecordScore={handleRecordScore} />
          )}

          {activeGame === 'tycoon' && (
            <GameTycoon progress={progress} onUpdateTycoon={handleUpdateTycoon} />
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-3.5">
          {GAMES_META.map((g, idx) => (
            <div
              key={g.id}
              className="rounded-2xl border p-4 flex flex-col justify-between gap-3 transition-transform hover:-translate-y-0.5"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span
                    className="text-xs font-extrabold tabular-nums"
                    style={{ color: g.accent }}
                  >
                    #{idx + 1} · {g.tag}
                  </span>
                </div>
                <h3 className="text-base font-extrabold">{g.title}</h3>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {g.subtitle}
                </p>
              </div>

              <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center justify-between text-xs">
                  <span style={{ color: 'var(--text-muted)' }}>أعلى سكور:</span>
                  <strong className="tabular-nums text-emerald-400">
                    {(progress.highScores[g.id] || 0).toLocaleString('en-US')}
                  </strong>
                </div>
                <button
                  type="button"
                  onClick={() => setActiveGame(g.id)}
                  className="w-full py-2 rounded-xl text-xs font-extrabold text-slate-950 flex items-center justify-center gap-1.5 cursor-pointer hover:brightness-110"
                  style={{ backgroundColor: g.accent }}
                >
                  <Play className="w-3.5 h-3.5" />
                  <span>العب الآن</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Upgrades Shop Modal */}
      {shopOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
          <div
            className="w-full max-w-2xl rounded-2xl border p-6 shadow-2xl space-y-4 my-6"
            style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <ShoppingBag className="w-5 h-5 text-amber-400" />
                <h3 className="text-lg font-extrabold">متجر التطويرات والمميزات</h3>
              </div>
              <div className="flex items-center gap-3">
                <span className="text-sm font-bold text-amber-400 tabular-nums">
                  رصيدك: {progress.coins} عملة
                </span>
                <button
                  type="button"
                  onClick={() => setShopOpen(false)}
                  className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {UPGRADE_DEFS.map((u) => {
                const lvl = progress.upgrades[u.key] || 0;
                const maxed = lvl >= u.maxLevel;
                const cost = getUpgradeCost(u, lvl);
                return (
                  <div
                    key={u.key}
                    className="p-3.5 rounded-xl border flex flex-col justify-between gap-2.5"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-sm">{u.title}</span>
                        <span className="text-xs font-bold tabular-nums" style={{ color: 'var(--primary)' }}>
                          Lv.{lvl}/{u.maxLevel}
                        </span>
                      </div>
                      <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                        {u.desc}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={maxed || progress.coins < cost}
                      onClick={() => handleBuyUpgrade(u.key)}
                      className="w-full py-1.5 rounded-lg text-xs font-bold text-slate-950 disabled:opacity-45 cursor-pointer"
                      style={{ backgroundColor: maxed ? '#10b981' : '#fbbf24' }}
                    >
                      {maxed ? 'مكتمل لأقصى مستوى ✓' : `ترقية (${cost} عملة)`}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
