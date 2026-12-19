import type { ArcadeProgress, GameId, GameMeta } from '../types/arcade';

export const ARCADE_STORAGE_KEY = 'elgenius_arcade_v1';
export const ARCADE_PIN = '2845';

export const GAMES_META: GameMeta[] = [
  {
    id: 'snake',
    title: 'الثعبان المتطور',
    subtitle: 'تفاح ذهبي، دروع حماية، وتسارع لا نهائي',
    tag: 'أركيد كلاسيك',
    controlsHint: 'الأسهم أو WASD أو أزرار اللمس',
    accent: '#10b981',
  },
  {
    id: 'bricks',
    title: 'كاسر الطوب اللانهائي',
    subtitle: 'موجات متجددة، كرات متعددة، وليزر ومضرب عريض',
    tag: 'موجات مستمرة',
    controlsHint: 'الماوس أو اللمس أو الأسهم يمين/يسار',
    accent: '#06b6d4',
  },
  {
    id: 'space',
    title: 'حرب الفضاء اللانهائية',
    subtitle: 'أسلحة متطورة وزعماء كل 5 موجات بدون نهاية',
    tag: 'أكشن وتطويرات',
    controlsHint: 'الماوس أو اللمس أو الأسهم للتحرك (إطلاق تلقائي)',
    accent: '#8b5cf6',
  },
  {
    id: 'dash',
    title: 'عدّاء النيون',
    subtitle: 'قفز مزدوج، دروع، وطائرات درون تتسارع مع السكور',
    tag: 'سباق لا نهائي',
    controlsHint: 'مسافة / سهم فوق للقفز (مرتين) — سهم تحت للانحناء',
    accent: '#f59e0b',
  },
  {
    id: 'dodge',
    title: 'تفادي النيازك',
    subtitle: 'نجاة وسط العواصف والليزر مع قنابل EMP وتبطيء الوقت',
    tag: 'تحدي سرعة',
    controlsHint: 'حرّك النواة بالماوس أو اللمس أو الأسهم',
    accent: '#ef4444',
  },
  {
    id: 'g2048',
    title: '2048 التحدي اللانهائي',
    subtitle: 'دمج أرقام لا ينتهي مع تراجع ومطرقة كسر',
    tag: 'ألغاز وذكاء',
    controlsHint: 'الأسهم أو السحب باللمس أو الأزرار',
    accent: '#38bdf8',
  },
  {
    id: 'tetris',
    title: 'تتريس السريعة',
    subtitle: 'مكعبات متساقطة بظل إسقاط ومضاعف كومبو',
    tag: 'كلاسيك لا نهائي',
    controlsHint: 'يمين/يسار للتحريك · فوق للدوران · مسافة للإسقاط',
    accent: '#a855f7',
  },
  {
    id: 'virus',
    title: 'صائد الفيروسات',
    subtitle: 'اضرب الفيروسات قبل انتهاء الوقت وتجنب ملفات النظام',
    tag: 'رد فعل سريع',
    controlsHint: 'اضغط بالماوس أو اللمس على الفيروسات فقط',
    accent: '#ec4899',
  },
  {
    id: 'memory',
    title: 'ذاكرة الدوائر',
    subtitle: 'كرر التسلسل المتزايد مع 3 قلوب وميزة تلميح',
    tag: 'تركيز وذاكرة',
    controlsHint: 'راقب الإضاءة ثم كرر الترتيب بالضغط',
    accent: '#14b8a6',
  },
  {
    id: 'tycoon',
    title: 'إمبراطورية الصيانة',
    subtitle: 'طوّر أدواتك، وظّف فنيين، وافتح فروعاً بمضاعف لا نهائي',
    tag: 'تطوير مستمر',
    controlsHint: 'اضغط لإصلاح الأجهزة واشترِ التطويرات',
    accent: '#eab308',
  },
];

export interface UpgradeDef {
  key: keyof ArcadeProgress['upgrades'];
  title: string;
  desc: string;
  maxLevel: number;
  baseCost: number;
  stepCost: number;
}

export const UPGRADE_DEFS: UpgradeDef[] = [
  {
    key: 'coinBoost',
    title: 'مضاعف العملات العام',
    desc: 'يزيد العملات المكتسبة من كل الألعاب بنسبة +25% لكل مستوى',
    maxLevel: 5,
    baseCost: 40,
    stepCost: 45,
  },
  {
    key: 'snakeShield',
    title: 'درع الثعبان الابتدائي',
    desc: 'يمنحك دروع حماية تنقذك من الاصطدام في لعبة الثعبان',
    maxLevel: 3,
    baseCost: 35,
    stepCost: 40,
  },
  {
    key: 'brickPaddle',
    title: 'توسيع مضرب الطوب',
    desc: 'يزيد عرض المضرب الأساسي في كاسر الطوب لتسهيل الصد',
    maxLevel: 4,
    baseCost: 30,
    stepCost: 35,
  },
  {
    key: 'spaceGuns',
    title: 'ترسانة سفينة الفضاء',
    desc: 'يرقّي سلاح البداية إلى طلقات مزدوجة أو ثلاثية أو رباعية',
    maxLevel: 3,
    baseCost: 50,
    stepCost: 60,
  },
  {
    key: 'dashJump',
    title: 'معزز عدّاء النيون',
    desc: 'يمنحك درع بداية ومضاعف نقاط أعلى في عدّاء النيون',
    maxLevel: 3,
    baseCost: 35,
    stepCost: 40,
  },
  {
    key: 'dodgeSlow',
    title: 'تصغير نواة النجاة',
    desc: 'يصغّر حجم النواة ويزيد تكرار ظهور قنابل EMP وتبطيء الوقت',
    maxLevel: 3,
    baseCost: 40,
    stepCost: 45,
  },
  {
    key: 'virusTime',
    title: 'معالج صائد الفيروسات',
    desc: 'يزيد وقت الموجة المبدئي ومكافأة نقاط الكومبو',
    maxLevel: 4,
    baseCost: 30,
    stepCost: 35,
  },
];

export function createDefaultArcade(): ArcadeProgress {
  const emptyScores: Record<GameId, number> = {
    snake: 0,
    bricks: 0,
    space: 0,
    dash: 0,
    dodge: 0,
    g2048: 0,
    tetris: 0,
    virus: 0,
    memory: 0,
    tycoon: 0,
  };
  return {
    coins: 50,
    highScores: { ...emptyScores },
    gamesPlayed: { ...emptyScores },
    upgrades: {
      coinBoost: 0,
      snakeShield: 0,
      brickPaddle: 0,
      spaceGuns: 0,
      dashJump: 0,
      dodgeSlow: 0,
      virusTime: 0,
    },
    tycoon: {
      money: 0,
      totalEarned: 0,
      clickLevel: 1,
      techs: 0,
      solderStations: 0,
      nvmeLabs: 0,
      serverFarms: 0,
      prestigeLevel: 0,
    },
  };
}

export function loadArcade(): ArcadeProgress {
  try {
    const raw = localStorage.getItem(ARCADE_STORAGE_KEY);
    if (!raw) {
      const def = createDefaultArcade();
      localStorage.setItem(ARCADE_STORAGE_KEY, JSON.stringify(def));
      return def;
    }
    const parsed = JSON.parse(raw) as Partial<ArcadeProgress>;
    const def = createDefaultArcade();
    return {
      coins: typeof parsed.coins === 'number' ? parsed.coins : def.coins,
      highScores: { ...def.highScores, ...(parsed.highScores || {}) },
      gamesPlayed: { ...def.gamesPlayed, ...(parsed.gamesPlayed || {}) },
      upgrades: { ...def.upgrades, ...(parsed.upgrades || {}) },
      tycoon: { ...def.tycoon, ...(parsed.tycoon || {}) },
    };
  } catch {
    return createDefaultArcade();
  }
}

export function saveArcade(data: ArcadeProgress): void {
  try {
    localStorage.setItem(ARCADE_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function getUpgradeCost(def: UpgradeDef, currentLevel: number): number {
  return def.baseCost + currentLevel * def.stepCost;
}
