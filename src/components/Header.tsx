import { useRef } from 'react';
import {
  Ban,
  BarChart3,
  BellRing,
  Building2,
  ClipboardList,
  Layers,
  ListOrdered,
  Lock,
  MessageCircle,
  Receipt,
  Settings,
  Table2,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { SectionId } from '../types/elgenius';
import { formatArabicDateFull } from '../utils/storage';

interface HeaderProps {
  activeSection: SectionId;
  appName: string;
  appSubtitle: string;
  logoSrc: string;
  hasPin: boolean;
  returnsCount?: number;
  dueRemindersCount?: number;
  onSelectSection: (section: SectionId) => void;
  onOpenLogoModal: () => void;
  onLockScreen: () => void;
  onTriggerSecretArcade: () => void;
}

const NAV_ITEMS: { id: SectionId; label: string; icon: typeof BarChart3 }[] = [
  { id: 'dashboard', label: 'لوحة التحكم', icon: BarChart3 },
  { id: 'orders', label: 'تذاكر الطلبات', icon: ClipboardList },
  { id: 'returns', label: 'المرتجعات', icon: Ban },
  { id: 'materials', label: 'منتجات المحل', icon: Layers },
  { id: 'whatsapp', label: 'واتساب العملاء', icon: MessageCircle },
  { id: 'tasks', label: 'المهام والتنبيهات', icon: ListOrdered },
  { id: 'warehouses', label: 'الموردين والشحن', icon: Building2 },
  { id: 'income', label: 'الدخل', icon: TrendingUp },
  { id: 'expenses', label: 'المصروفات', icon: Receipt },
  { id: 'advances', label: 'السلف', icon: Wallet },
  { id: 'inventory', label: 'جرد المحل', icon: Table2 },
  { id: 'settings', label: 'الإعدادات', icon: Settings },
];

export function Header({
  activeSection,
  appName,
  appSubtitle,
  logoSrc,
  hasPin,
  returnsCount = 0,
  dueRemindersCount = 0,
  onSelectSection,
  onOpenLogoModal,
  onLockScreen,
  onTriggerSecretArcade,
}: HeaderProps) {
  const todayLabel = formatArabicDateFull();
  const secretClicksRef = useRef<{ count: number; timer?: number }>({ count: 0 });

  const handleBrandClick = () => {
    const state = secretClicksRef.current;
    if (state.timer) window.clearTimeout(state.timer);
    state.count += 1;
    if (state.count >= 5) {
      state.count = 0;
      onTriggerSecretArcade();
      return;
    }
    state.timer = window.setTimeout(() => {
      state.count = 0;
    }, 2500);
  };

  return (
    <header
      className="sticky top-0 z-30 border-b backdrop-blur-md"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--bg-panel) 90%, transparent)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between gap-4 py-2.5">
          <div className="flex items-center gap-3.5 min-w-0">
            <button
              type="button"
              onClick={onOpenLogoModal}
              title="اضغط لمعاينة الشعار بحجم أكبر"
              className="logo-ring-wrapper w-11 h-11 shrink-0 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 rounded-full"
            >
              <span className="logo-ring-spinner" aria-hidden="true" />
              <span className="logo-ring-pulse" aria-hidden="true" />
              <img
                src={logoSrc}
                alt={appName}
                referrerPolicy="no-referrer"
                className="relative z-10 w-10 h-10 rounded-full object-cover border border-cyan-400/60 bg-[#0b1120]"
              />
            </button>

            <div className="flex items-baseline gap-3 min-w-0">
              <span
                onClick={handleBrandClick}
                className="brand-elgenius text-2xl sm:text-[26px] font-extrabold tracking-wide whitespace-nowrap shrink-0 cursor-default select-none"
              >
                {appName}
              </span>
              <span
                className="hidden md:inline-block text-xs whitespace-nowrap truncate"
                style={{ color: 'var(--text-muted)' }}
              >
                {appSubtitle}
              </span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {dueRemindersCount > 0 && (
              <button
                type="button"
                onClick={() => onSelectSection('tasks')}
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-amber-500/40 bg-amber-500/15 text-amber-300 text-xs font-bold animate-pulse cursor-pointer"
                title="يوجد تنبيهات مواعيد نشطة الآن"
              >
                <BellRing className="w-3.5 h-3.5" />
                <span className="font-mono-num">{dueRemindersCount}</span>
              </button>
            )}
            <div
              className="hidden sm:block text-xs sm:text-sm font-medium whitespace-nowrap"
              style={{ color: 'var(--text-muted)' }}
            >
              {todayLabel}
            </div>
            {hasPin && (
              <button
                type="button"
                onClick={onLockScreen}
                title="قفل الشاشة برقم سري"
                className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold hover:bg-white/10 transition-colors cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <Lock className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden sm:inline">قفل</span>
              </button>
            )}
          </div>
        </div>

        <nav
          aria-label="التنقل الرئيسي"
          className="flex items-center gap-1.5 overflow-x-auto pb-2.5 pt-1 no-scrollbar"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const isActive = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-all duration-200 cursor-pointer ${
                  isActive ? 'text-slate-950 shadow-md' : 'hover:bg-white/5'
                }`}
                style={
                  isActive
                    ? {
                        backgroundColor: 'var(--primary)',
                        boxShadow: '0 4px 16px var(--primary-glow)',
                      }
                    : { color: 'var(--text-main)' }
                }
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
                {item.id === 'returns' && returnsCount > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded text-[10px] font-mono-num font-bold ${
                      isActive ? 'bg-slate-950/20 text-slate-950' : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {returnsCount}
                  </span>
                )}
                {item.id === 'tasks' && dueRemindersCount > 0 && (
                  <span
                    className={`px-1.5 py-0.2 rounded text-[10px] font-mono-num font-bold ${
                      isActive ? 'bg-slate-950/20 text-slate-950' : 'bg-amber-500/25 text-amber-300'
                    }`}
                  >
                    {dueRemindersCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>
    </header>
  );
}
