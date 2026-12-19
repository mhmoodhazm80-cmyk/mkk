import { useEffect, useMemo, useState } from 'react';
import {
  AlarmClock,
  AlertTriangle,
  Banknote,
  Building2,
  CheckCircle2,
  Wand2,
  Landmark,
  Layers,
  LayoutGrid,
  MessageCircle,
  Package,
  Plus,
  Receipt,
  Scale,
  Sparkles,
  TrendingUp,
  UserCheck,
  Wallet,
} from 'lucide-react';
import type { DashboardStyleId, ElgeniusDB, SectionId } from '../types/elgenius';
import { formatMoney, sortByDateDesc, todayISO } from '../utils/storage';
import { PrintExportMenu } from './PrintExportMenu';

interface DashboardViewProps {
  db: ElgeniusDB;
  onNavigate: (section: SectionId) => void;
  onChangeDashboardStyle: (style: DashboardStyleId) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

function useCountUp(target: number, enabled: boolean, duration = 600): number {
  const [val, setVal] = useState(enabled ? 0 : target);

  useEffect(() => {
    if (!enabled) {
      setVal(target);
      return;
    }
    const startTime = performance.now();
    let raf = 0;

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setVal(Math.round(target * eased));
      if (progress < 1) {
        raf = requestAnimationFrame(step);
      }
    };

    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, enabled, duration]);

  return val;
}

const STYLE_LABELS: { id: DashboardStyleId; label: string }[] = [
  { id: 'classic', label: 'القياسي الشامل' },
  { id: 'executive', label: 'الموردين والشحن' },
  { id: 'production', label: 'تتبع الطلبات' },
  { id: 'finance', label: 'الخزنة والتحويلات' },
  { id: 'compact', label: 'السريع المضغوط' },
];

export function DashboardView({
  db,
  onNavigate,
  onChangeDashboardStyle,
  onNotify,
}: DashboardViewProps) {
  const today = todayISO();
  const style = db.settings.dashboardStyle || 'classic';

  const activeOrdersList = useMemo(() => db.tickets.filter((t) => !t.rejected), [db.tickets]);
  const returnedOrdersCount = db.tickets.filter((t) => Boolean(t.rejected)).length;
  const inProgressOrders = activeOrdersList.filter((t) => t.status !== 'تم التسليم');
  const completedOrders = activeOrdersList.filter((t) => t.status === 'تم التسليم');

  const activePiecesCount = inProgressOrders.reduce(
    (s, o) => s + (Number(o.totalPieces) || 0),
    0
  );
  const totalDepositsActive = inProgressOrders.reduce(
    (s, o) => s + (Number(o.deposit) || 0),
    0
  );
  const totalRemainingActive = inProgressOrders.reduce(
    (s, o) => s + Math.max(0, (Number(o.cost) || 0) - (Number(o.deposit) || 0)),
    0
  );

  const openTasksCount = db.tasks.filter((t) => t.status !== 'تمت').length;
  const upcomingReminders = useMemo(
    () =>
      db.reminders
        .filter((r) => !r.done)
        .sort((a, b) => `${a.date} ${a.time}`.localeCompare(`${b.date} ${b.time}`)),
    [db.reminders]
  );

  const lowMaterials = db.parts.filter((p) => p.quantity <= p.alertThreshold);
  const totalIncome = db.income.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const totalExpenses = db.expenses.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const pendingAdvances = db.advances
    .filter((a) => a.status === 'معلقة')
    .reduce((s, a) => s + (Number(a.amount) || 0), 0);
  const netProfit = totalIncome - totalExpenses;

  // Daily Cashbox Closing Summary
  const todayIncomeList = db.income.filter((r) => r.date === today);
  const todayExpensesTotal = db.expenses
    .filter((r) => r.date === today)
    .reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const todayCash = todayIncomeList
    .filter((r) => r.paymentMethod === 'نقدي')
    .reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const todayWallet = todayIncomeList
    .filter((r) => r.paymentMethod === 'فودافون كاش')
    .reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const todayInstapay = todayIncomeList
    .filter((r) => r.paymentMethod === 'انستاباي')
    .reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const todayBank = todayIncomeList
    .filter((r) => r.paymentMethod === 'تحويل بنكي')
    .reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const todayIncomeTotal = todayCash + todayWallet + todayInstapay + todayBank;
  const todayNet = todayIncomeTotal - todayExpensesTotal;

  // Suppliers & shipping companies summary
  const accountBalances = useMemo(() => {
    let officesOweUs = 0;
    let weOweSuppliers = 0;
    const rows = db.warehouses.map((w) => {
      let net = Number(w.openingBalance) || 0;
      for (const tx of db.warehouseTxs) {
        if (tx.warehouseId !== w.id) continue;
        const val = Number(tx.total) || 0;
        if (tx.type === 'taken_from') net += val;
        else if (tx.type === 'paid_to') net -= val;
        else if (tx.type === 'given_to') net -= val;
        else if (tx.type === 'received_from') net += val;
      }
      if (net < 0) officesOweUs += Math.abs(net);
      else if (net > 0) weOweSuppliers += net;
      return { warehouse: w, net };
    });
    return { officesOweUs, weOweSuppliers, rows };
  }, [db.warehouses, db.warehouseTxs]);

  // Production Lines stats
  const lineStats = useMemo(() => {
    const map = new Map<string, { count: number; pieces: number; totalCost: number }>();
    for (const t of activeOrdersList) {
      const line = (t.technician || 'خط عام').trim() || 'خط عام';
      const cur = map.get(line) || { count: 0, pieces: 0, totalCost: 0 };
      cur.count += 1;
      cur.pieces += Number(t.totalPieces) || 0;
      cur.totalCost += Number(t.cost) || 0;
      map.set(line, cur);
    }
    return Array.from(map.entries()).map(([name, st]) => ({ name, ...st }));
  }, [activeOrdersList]);

  const anim = db.settings.animationsEnabled;
  const cInProgress = useCountUp(inProgressOrders.length, anim);
  const cCompleted = useCountUp(completedOrders.length, anim);
  const cPieces = useCountUp(activePiecesCount, anim);
  const cLowParts = useCountUp(lowMaterials.length, anim);
  const cIncome = useCountUp(totalIncome, anim);
  const cExpenses = useCountUp(totalExpenses, anim);
  const cAdvances = useCountUp(pendingAdvances, anim);
  const cNet = useCountUp(netProfit, anim);

  const maxChartVal = Math.max(totalIncome, totalExpenses, pendingAdvances, 1);
  const incomePct = Math.round((totalIncome / maxChartVal) * 100);
  const expensePct = Math.round((totalExpenses / maxChartVal) * 100);
  const advancePct = Math.round((pendingAdvances / maxChartVal) * 100);

  const recentOrders = sortByDateDesc(activeOrdersList).slice(0, 5);

  const statCards = [
    {
      label: 'طلبات جارية (تجهيز وشحن)',
      value: String(cInProgress),
      color: 'var(--primary)',
      icon: Sparkles,
      target: 'orders' as SectionId,
    },
    {
      label: 'إجمالي القطع بالطلبات',
      value: `${cPieces.toLocaleString('en-US')} قطعة`,
      color: '#38bdf8',
      icon: Layers,
      target: 'orders' as SectionId,
    },
    {
      label: 'طلبات تم تسليمها',
      value: String(cCompleted),
      color: '#10b981',
      icon: CheckCircle2,
      target: 'orders' as SectionId,
    },
    {
      label: 'منتجات قاربت على النفاد',
      value: String(cLowParts),
      color: lowMaterials.length > 0 ? '#f59e0b' : '#94a3b8',
      icon: AlertTriangle,
      target: 'materials' as SectionId,
    },
    {
      label: 'إجمالي الدخل المحصّل',
      value: formatMoney(cIncome),
      color: '#10b981',
      icon: TrendingUp,
      target: 'income' as SectionId,
    },
    {
      label: 'إجمالي المصروفات',
      value: formatMoney(cExpenses),
      color: '#ef4444',
      icon: Receipt,
      target: 'expenses' as SectionId,
    },
    {
      label: 'السلف المعلقة',
      value: formatMoney(cAdvances),
      color: '#f59e0b',
      icon: Wallet,
      target: 'advances' as SectionId,
    },
    {
      label: 'صافي الربح',
      value: formatMoney(cNet),
      color: netProfit >= 0 ? '#10b981' : '#ef4444',
      icon: Scale,
      target: 'income' as SectionId,
    },
  ];

  // Shared Header + Quick Style Switcher
  const renderHeader = () => (
    <div className="flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold flex items-center gap-2">
          <Wand2 className="w-6 h-6" style={{ color: 'var(--primary)' }} />
          <span>لوحة تحكم {db.settings.appName || 'مصطفى ماجك'}</span>
        </h1>
        <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
          {db.settings.appSubtitle || 'متابعة تذاكر العملاء والشحن ومخزون الألعاب السحرية والتحويلات'}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2.5">
        <div
          className="flex items-center gap-1 p-1 rounded-xl border overflow-x-auto"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <LayoutGrid className="w-3.5 h-3.5 mx-1.5 opacity-60 shrink-0" />
          {STYLE_LABELS.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => onChangeDashboardStyle(s.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-bold whitespace-nowrap cursor-pointer transition-colors ${
                style === s.id ? 'text-slate-950' : 'hover:bg-white/5'
              }`}
              style={
                style === s.id
                  ? { backgroundColor: 'var(--primary)' }
                  : { color: 'var(--text-muted)' }
              }
            >
              {s.label}
            </button>
          ))}
        </div>

        <PrintExportMenu
          onNotify={onNotify}
          getPayload={() => ({
            title: `ملخص لوحة التحكم — ${db.settings.appName}`,
            filenameBase: 'mostafa_magic_dashboard_summary',
            watermark: db.settings.printWatermark,
            appName: db.settings.appName,
            appSubtitle: db.settings.appSubtitle,
            customLogo: db.settings.customLogo,
            columns: [
              { key: 'metric', label: 'البند' },
              { key: 'value', label: 'القيمة' },
            ],
            rows: [
              { metric: 'طلبات جارية (تجهيز وشحن)', value: inProgressOrders.length },
              { metric: 'إجمالي القطع بالطلبات', value: `${activePiecesCount} قطعة` },
              { metric: 'طلبات تم تسليمها', value: completedOrders.length },
              { metric: 'المرتجع من الشحن', value: returnedOrdersCount },
              { metric: 'مدفوعات وتحويلات الطلبات الجارية', value: formatMoney(totalDepositsActive) },
              { metric: 'باقي مستحق عند الاستلام', value: formatMoney(totalRemainingActive) },
              { metric: 'مستحقات المحل لدى شركات الشحن والعملاء', value: formatMoney(accountBalances.officesOweUs) },
              { metric: 'مستحقات الموردين علينا', value: formatMoney(accountBalances.weOweSuppliers) },
              { metric: 'إجمالي الدخل', value: formatMoney(totalIncome) },
              { metric: 'إجمالي المصروفات', value: formatMoney(totalExpenses) },
              { metric: 'السلف المعلقة', value: formatMoney(pendingAdvances) },
              { metric: 'صافي الربح', value: formatMoney(netProfit) },
            ],
            totalsLabel: 'صافي الربح (الدخل - المصروفات)',
            totalsValue: formatMoney(netProfit),
          })}
        />
      </div>
    </div>
  );

  // STYLE 2: EXECUTIVE (Office & Wholesale Focus)
  if (style === 'executive') {
    return (
      <div className="space-y-6">
        {renderHeader()}

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
          <div className="theme-card rounded-2xl border p-5" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--primary)' }}>
            <div className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>مستحقات المحل عند العملاء والشحن</div>
            <div className="text-2xl font-extrabold text-emerald-400 tabular-nums mt-2">
              {formatMoney(accountBalances.officesOweUs)}
            </div>
            <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>أرصدة شركات الشحن وعملاء الجملة</div>
          </div>

          <div className="theme-card rounded-2xl border p-5" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}>
            <div className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>مدفوعات مستلمة (انستاباي / فودافون كاش)</div>
            <div className="text-2xl font-extrabold text-cyan-400 tabular-nums mt-2">
              {formatMoney(totalDepositsActive)}
            </div>
            <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>متبقي عند الاستلام: {formatMoney(totalRemainingActive)}</div>
          </div>

          <div className="theme-card rounded-2xl border p-5" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}>
            <div className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>القطع الجارية بالتذاكر</div>
            <div className="text-2xl font-extrabold tabular-nums mt-2" style={{ color: 'var(--primary)' }}>
              {activePiecesCount.toLocaleString('en-US')} قطعة
            </div>
            <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>موزعة على {inProgressOrders.length} طلب نشط</div>
          </div>

          <div className="theme-card rounded-2xl border p-5" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}>
            <div className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>صافي الربح المسجل</div>
            <div className="text-2xl font-extrabold tabular-nums mt-2" style={{ color: netProfit >= 0 ? '#10b981' : '#ef4444' }}>
              {formatMoney(netProfit)}
            </div>
            <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>اليوم: {formatMoney(todayNet)}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <section className="theme-card lg:col-span-7 rounded-2xl border p-5 space-y-4" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5" style={{ color: 'var(--primary)' }} />
                <h2 className="text-base font-extrabold">أرصدة الموردين وشركات الشحن وعملاء الجملة</h2>
              </div>
              <button type="button" onClick={() => onNavigate('warehouses')} className="text-xs font-bold hover:underline cursor-pointer" style={{ color: 'var(--primary)' }}>
                فتح دفتر الحسابات
              </button>
            </div>

            <div className="space-y-2.5">
              {accountBalances.rows.slice(0, 6).map(({ warehouse, net }) => (
                <div
                  key={warehouse.id}
                  className="flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm"
                  style={{ backgroundColor: 'var(--bg-panel-alt)', borderColor: 'var(--border-subtle)' }}
                >
                  <div>
                    <div className="font-bold">{warehouse.name}</div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {warehouse.role || 'حساب'} {warehouse.location ? `· ${warehouse.location}` : ''}
                    </div>
                  </div>
                  <div className="text-left tabular-nums font-extrabold text-xs sm:text-sm" style={{ color: Math.abs(net) < 0.01 ? '#94a3b8' : net < 0 ? '#10b981' : '#f59e0b' }}>
                    {Math.abs(net) < 0.01
                      ? 'متصفر'
                      : net < 0
                        ? `عاوز منه ${formatMoney(Math.abs(net))}`
                        : `عليا له ${formatMoney(net)}`}
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="theme-card lg:col-span-5 rounded-2xl border p-5 space-y-4" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <AlarmClock className="w-5 h-5 text-amber-400" />
                <h2 className="text-base font-extrabold">تنبيهات ومواعيد قريبة</h2>
              </div>
              <button type="button" onClick={() => onNavigate('tasks')} className="text-xs font-bold hover:underline cursor-pointer" style={{ color: 'var(--primary)' }}>
                إدارة التنبيهات
              </button>
            </div>

            {upcomingReminders.length === 0 ? (
              <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                لا توجد تنبيهات نشطة حالياً
              </div>
            ) : (
              <div className="space-y-2.5">
                {upcomingReminders.slice(0, 5).map((r) => (
                  <div key={r.id} className="rounded-xl border p-3 text-xs space-y-1" style={{ backgroundColor: 'var(--bg-panel-alt)', borderColor: 'var(--border-subtle)' }}>
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-sm">{r.title}</span>
                      <span className="font-mono-num text-cyan-400 font-bold">{r.date} {r.time}</span>
                    </div>
                    {r.clientName && <div style={{ color: 'var(--text-muted)' }}>{r.clientName} {r.orderNumber ? `(${r.orderNumber})` : ''}</div>}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>
    );
  }

  // STYLE 3: ORDER TRACKING BOARD (Kanban Stages)
  if (style === 'production') {
    const col1 = inProgressOrders.filter((o) => o.status === 'لسه بيجهز');
    const col2 = inProgressOrders.filter((o) => o.status === 'لسه بيتسلم');
    const col3 = completedOrders;

    const columns = [
      { title: 'لسه بيجهز', items: col1, color: '#f59e0b' },
      { title: 'لسه بيتسلم (مع الشحن)', items: col2, color: '#06b6d4' },
      { title: 'تم التسليم', items: col3, color: '#10b981' },
    ];

    return (
      <div className="space-y-6">
        {renderHeader()}

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {columns.map((col) => {
            const colPieces = col.items.reduce((s, o) => s + (Number(o.totalPieces) || 0), 0);
            return (
              <div
                key={col.title}
                className="theme-card rounded-2xl border p-4 space-y-3"
                style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center justify-between pb-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="flex items-center gap-2">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: col.color }} />
                    <h2 className="text-sm font-extrabold">{col.title}</h2>
                  </div>
                  <span className="text-xs font-mono-num font-bold" style={{ color: col.color }}>
                    {col.items.length} ({colPieces} ق)
                  </span>
                </div>

                {col.items.length === 0 ? (
                  <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    لا توجد طلبات في هذه الحالة
                  </div>
                ) : (
                  <div className="space-y-2.5">
                    {col.items.map((ord) => {
                      const rem = Math.max(0, (Number(ord.cost) || 0) - (Number(ord.deposit) || 0));
                      return (
                        <button
                          key={ord.id}
                          type="button"
                          onClick={() => onNavigate('orders')}
                          className="w-full text-right rounded-xl border p-3 hover:border-cyan-400/50 transition-all cursor-pointer space-y-1.5"
                          style={{ backgroundColor: 'var(--bg-panel-alt)', borderColor: 'var(--border-subtle)' }}
                        >
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-mono-num font-bold" style={{ color: col.color }}>{ord.ticketNumber}</span>
                            <span className="font-bold">{ord.status}</span>
                          </div>
                          <div className="font-bold text-sm">{ord.customerName}</div>
                          <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                            {ord.deviceType} — {ord.model}
                          </div>
                          <div className="flex items-center justify-between text-[11px] pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                            <span>{ord.totalPieces || 0} قطعة ({ord.technician || 'عام'})</span>
                            <span className="text-amber-400 font-bold tabular-nums">متبقي: {formatMoney(rem)}</span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  // STYLE 4: FINANCE & DEPOSITS FOCUS
  if (style === 'finance') {
    return (
      <div className="space-y-6">
        {renderHeader()}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="theme-card rounded-2xl border p-5" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>إجمالي الدخل المحصّل</div>
            <div className="text-2xl font-extrabold text-emerald-400 tabular-nums mt-2">{formatMoney(totalIncome)}</div>
          </div>
          <div className="theme-card rounded-2xl border p-5" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>إجمالي المصروفات والمشتريات</div>
            <div className="text-2xl font-extrabold text-rose-400 tabular-nums mt-2">{formatMoney(totalExpenses)}</div>
          </div>
          <div className="theme-card rounded-2xl border p-5" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>مدفوعات مستلمة vs باقي منتظر</div>
            <div className="text-lg font-extrabold text-cyan-400 tabular-nums mt-2">{formatMoney(totalDepositsActive)}</div>
            <div className="text-xs text-amber-400 font-bold mt-1">باقي عند الاستلام: {formatMoney(totalRemainingActive)}</div>
          </div>
          <div className="theme-card rounded-2xl border p-5" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}>
            <div className="text-xs" style={{ color: 'var(--text-muted)' }}>السلف المعلقة</div>
            <div className="text-2xl font-extrabold text-amber-400 tabular-nums mt-2">{formatMoney(pendingAdvances)}</div>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          <section className="theme-card rounded-2xl border p-5" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Landmark className="w-5 h-5" style={{ color: 'var(--primary)' }} />
                <h2 className="text-base font-extrabold">تفاصيل تقفيل اليوم ({today})</h2>
              </div>
              <span className="text-sm font-extrabold tabular-nums" style={{ color: todayNet >= 0 ? '#10b981' : '#ef4444' }}>
                صافي اليوم: {formatMoney(todayNet)}
              </span>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {[
                { label: 'نقدي بالدرج', val: todayCash, color: 'text-emerald-400' },
                { label: 'فودافون كاش', val: todayWallet, color: 'text-cyan-400' },
                { label: 'انستاباي', val: todayInstapay, color: 'text-sky-400' },
                { label: 'تحويل بنكي', val: todayBank, color: 'text-violet-400' },
                { label: 'مصروفات اليوم', val: todayExpensesTotal, color: 'text-rose-400' },
                { label: 'دخل اليوم', val: todayIncomeTotal, color: 'text-emerald-300' },
              ].map((box) => (
                <div key={box.label} className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg-panel-alt)', borderColor: 'var(--border-subtle)' }}>
                  <div className="text-xs" style={{ color: 'var(--text-muted)' }}>{box.label}</div>
                  <div className={`text-base font-extrabold tabular-nums mt-1 ${box.color}`}>{formatMoney(box.val)}</div>
                </div>
              ))}
            </div>
          </section>

          <section className="theme-card rounded-2xl border p-5 space-y-3" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}>
            <h2 className="text-base font-extrabold">تذاكر لها متبقي مالي عند الاستلام</h2>
            <div className="space-y-2 max-h-64 overflow-y-auto">
              {inProgressOrders.map((o) => {
                const rem = Math.max(0, (Number(o.cost) || 0) - (Number(o.deposit) || 0));
                return (
                  <div key={o.id} className="flex items-center justify-between rounded-xl border px-3 py-2 text-xs" style={{ backgroundColor: 'var(--bg-panel-alt)', borderColor: 'var(--border-subtle)' }}>
                    <div>
                      <div className="font-bold">{o.customerName} <span className="font-mono-num text-cyan-400">({o.ticketNumber})</span></div>
                      <div style={{ color: 'var(--text-muted)' }}>الإجمالي: {formatMoney(o.cost)} · مدفوع: {formatMoney(o.deposit || 0)}</div>
                    </div>
                    <div className="font-extrabold text-amber-400 tabular-nums">{formatMoney(rem)}</div>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    );
  }

  // STYLE 5: COMPACT QUICK LAUNCH
  if (style === 'compact') {
    const quickActions = [
      { label: 'تسجيل تذكرة طلب جديدة', icon: Plus, target: 'orders' as SectionId, color: 'var(--primary)' },
      { label: 'الموردين وشركات الشحن', icon: Building2, target: 'warehouses' as SectionId, color: '#38bdf8' },
      { label: 'واتساب العملاء', icon: MessageCircle, target: 'whatsapp' as SectionId, color: '#10b981' },
      { label: 'المهام والتنبيهات', icon: AlarmClock, target: 'tasks' as SectionId, color: '#f59e0b' },
      { label: 'سجل الدخل والمبيعات', icon: Banknote, target: 'income' as SectionId, color: '#10b981' },
      { label: 'جرد محل الألعاب السحرية', icon: Sparkles, target: 'inventory' as SectionId, color: '#a78bfa' },
    ];

    return (
      <div className="space-y-5">
        {renderHeader()}

        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
          {quickActions.map((act) => {
            const Icon = act.icon;
            return (
              <button
                key={act.label}
                type="button"
                onClick={() => onNavigate(act.target)}
                className="theme-card rounded-2xl border p-4 text-center flex flex-col items-center justify-center gap-2 hover:-translate-y-0.5 hover:border-cyan-400/50 transition-all cursor-pointer"
                style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="w-10 h-10 rounded-xl flex items-center justify-center bg-white/5">
                  <Icon className="w-5 h-5" style={{ color: act.color }} />
                </div>
                <span className="text-xs font-extrabold">{act.label}</span>
              </button>
            );
          })}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
          {statCards.slice(0, 4).map((card) => (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigate(card.target)}
              className="theme-card text-right rounded-xl border p-4 cursor-pointer"
              style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>{card.label}</div>
              <div className="text-xl font-extrabold tabular-nums mt-1" style={{ color: card.color }}>{card.value}</div>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="theme-card rounded-xl border p-4 space-y-2.5" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}>
            <h3 className="text-sm font-extrabold flex items-center gap-2">
              <AlarmClock className="w-4 h-4 text-amber-400" />
              <span>تنبيهات اليوم والقادم ({upcomingReminders.length})</span>
            </h3>
            {upcomingReminders.slice(0, 4).map((r) => (
              <div key={r.id} className="flex items-center justify-between text-xs rounded-lg border px-3 py-2" style={{ backgroundColor: 'var(--bg-panel-alt)', borderColor: 'var(--border-subtle)' }}>
                <span className="font-bold">{r.title}</span>
                <span className="font-mono-num text-cyan-400">{r.date} {r.time}</span>
              </div>
            ))}
          </div>

          <div className="theme-card rounded-xl border p-4 space-y-2.5" style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}>
            <h3 className="text-sm font-extrabold flex items-center gap-2">
              <Package className="w-4 h-4" style={{ color: 'var(--primary)' }} />
              <span>أحدث الطلبات النشطة</span>
            </h3>
            {recentOrders.slice(0, 4).map((o) => (
              <div key={o.id} className="flex items-center justify-between text-xs rounded-lg border px-3 py-2" style={{ backgroundColor: 'var(--bg-panel-alt)', borderColor: 'var(--border-subtle)' }}>
                <span className="font-bold">{o.customerName} — {o.deviceType}</span>
                <span className="font-bold text-cyan-400">{o.status}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // STYLE 1: CLASSIC COMPREHENSIVE FACTORY DASHBOARD
  return (
    <div className="space-y-6">
      {renderHeader()}

      {/* 8 Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {statCards.map((card, index) => {
          const Icon = card.icon;
          return (
            <button
              key={card.label}
              type="button"
              onClick={() => onNavigate(card.target)}
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: 'var(--border-subtle)',
                animationDelay: `${index * 40}ms`,
              }}
              className="theme-card stagger-item text-right rounded-xl border p-4 sm:p-5 transition-all duration-200 hover:-translate-y-0.5 hover:border-cyan-500/40 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2 mb-3">
                <span className="text-xs sm:text-sm font-semibold" style={{ color: 'var(--text-muted)' }}>
                  {card.label}
                </span>
                <Icon className="w-5 h-5 shrink-0" style={{ color: card.color }} />
              </div>
              <div
                className="text-xl sm:text-2xl font-extrabold tabular-nums"
                style={{ color: card.color }}
              >
                {card.value}
              </div>
            </button>
          );
        })}
      </div>

      {/* Daily Cashbox Closing + Production Lines Performance */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section
          className="theme-card lg:col-span-7 rounded-xl border p-5 stagger-item"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-subtle)',
            animationDelay: '180ms',
          }}
        >
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <Landmark className="w-5 h-5" style={{ color: 'var(--primary)' }} />
              <h2 className="text-base sm:text-lg font-bold">تقفيل الدرج والمستحقات اليومية</h2>
            </div>
            <span className="font-mono-num text-xs" style={{ color: 'var(--text-muted)' }}>
              {today}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            <div className="rounded-lg border p-3" style={{ backgroundColor: 'var(--bg-panel-alt)', borderColor: 'var(--border-subtle)' }}>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>نقدي بالدرج اليوم</div>
              <div className="text-base font-extrabold tabular-nums text-emerald-400 mt-1">
                {formatMoney(todayCash)}
              </div>
            </div>
            <div className="rounded-lg border p-3" style={{ backgroundColor: 'var(--bg-panel-alt)', borderColor: 'var(--border-subtle)' }}>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>فودافون كاش اليوم</div>
              <div className="text-base font-extrabold tabular-nums text-cyan-400 mt-1">
                {formatMoney(todayWallet)}
              </div>
            </div>
            <div className="rounded-lg border p-3" style={{ backgroundColor: 'var(--bg-panel-alt)', borderColor: 'var(--border-subtle)' }}>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>انستاباي / بنكي اليوم</div>
              <div className="text-base font-extrabold tabular-nums text-sky-400 mt-1">
                {formatMoney(todayInstapay + todayBank)}
              </div>
            </div>
            <div className="rounded-lg border p-3" style={{ backgroundColor: 'var(--bg-panel-alt)', borderColor: 'var(--border-subtle)' }}>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>مدفوعات مستلمة (جاري)</div>
              <div className="text-base font-extrabold tabular-nums text-cyan-300 mt-1">
                {formatMoney(totalDepositsActive)}
              </div>
            </div>
            <div className="rounded-lg border p-3" style={{ backgroundColor: 'var(--bg-panel-alt)', borderColor: 'var(--border-subtle)' }}>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>باقي عند الاستلام</div>
              <div className="text-base font-extrabold tabular-nums text-amber-400 mt-1">
                {formatMoney(totalRemainingActive)}
              </div>
            </div>
            <div className="rounded-lg border p-3" style={{ backgroundColor: 'var(--bg-panel-alt)', borderColor: 'var(--border-subtle)' }}>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>صافي اليوم</div>
              <div
                className="text-base font-extrabold tabular-nums mt-1"
                style={{ color: todayNet >= 0 ? '#10b981' : '#ef4444' }}
              >
                {formatMoney(todayNet)}
              </div>
            </div>
          </div>
        </section>

        <section
          className="theme-card lg:col-span-5 rounded-xl border p-5 stagger-item"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-subtle)',
            animationDelay: '220ms',
          }}
        >
          <div className="flex items-center justify-between gap-2 mb-4">
            <div className="flex items-center gap-2">
              <UserCheck className="w-5 h-5" style={{ color: 'var(--primary)' }} />
              <h2 className="text-base sm:text-lg font-bold">توزيع الطلبات حسب الشحن / التجهيز</h2>
            </div>
            <span className="text-xs font-bold text-sky-400">{openTasksCount} مهمة نشطة</span>
          </div>
          {lineStats.length === 0 ? (
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              لا توجد طلبات مسجلة بعد.
            </p>
          ) : (
            <div className="space-y-2.5">
              {lineStats.map((t) => (
                <div
                  key={t.name}
                  className="flex items-center justify-between rounded-lg border px-3 py-2.5 text-xs sm:text-sm"
                  style={{
                    backgroundColor: 'var(--bg-panel-alt)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div>
                    <div className="font-bold">{t.name}</div>
                    <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                      {t.count} طلب · <span className="tabular-nums font-semibold">{t.pieces} قطعة</span>
                    </div>
                  </div>
                  <div className="tabular-nums font-extrabold" style={{ color: 'var(--primary)' }}>
                    {formatMoney(t.totalCost)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Financial Comparison + Recent Orders */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <section
          className="theme-card lg:col-span-6 rounded-xl border p-5 stagger-item"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-subtle)',
            animationDelay: '260ms',
          }}
        >
          <div className="flex items-center justify-between mb-5">
            <h2 className="text-base sm:text-lg font-bold">
              المقارنة المالية (الدخل / المصروفات / السلف)
            </h2>
            <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
              جنيه مصري
            </span>
          </div>

          <div className="h-56 flex items-end justify-around gap-6 px-4 pt-6 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex flex-col items-center gap-2 h-full justify-end flex-1 max-w-[110px]">
              <span className="text-xs font-bold tabular-nums text-emerald-400">
                {formatMoney(totalIncome)}
              </span>
              <div className="w-full h-36 flex items-end justify-center bg-black/20 rounded-t-lg overflow-hidden p-1">
                <div
                  className="w-full rounded-t-md bg-gradient-to-t from-emerald-600 to-emerald-400 transition-all duration-700"
                  style={{ height: `${Math.max(4, incomePct)}%` }}
                />
              </div>
              <span className="text-xs sm:text-sm font-semibold">الدخل</span>
            </div>

            <div className="flex flex-col items-center gap-2 h-full justify-end flex-1 max-w-[110px]">
              <span className="text-xs font-bold tabular-nums text-rose-400">
                {formatMoney(totalExpenses)}
              </span>
              <div className="w-full h-36 flex items-end justify-center bg-black/20 rounded-t-lg overflow-hidden p-1">
                <div
                  className="w-full rounded-t-md bg-gradient-to-t from-rose-600 to-rose-400 transition-all duration-700"
                  style={{ height: `${Math.max(4, expensePct)}%` }}
                />
              </div>
              <span className="text-xs sm:text-sm font-semibold">المصروفات</span>
            </div>

            <div className="flex flex-col items-center gap-2 h-full justify-end flex-1 max-w-[110px]">
              <span className="text-xs font-bold tabular-nums text-amber-400">
                {formatMoney(pendingAdvances)}
              </span>
              <div className="w-full h-36 flex items-end justify-center bg-black/20 rounded-t-lg overflow-hidden p-1">
                <div
                  className="w-full rounded-t-md bg-gradient-to-t from-amber-600 to-amber-400 transition-all duration-700"
                  style={{ height: `${Math.max(4, advancePct)}%` }}
                />
              </div>
              <span className="text-xs sm:text-sm font-semibold">السلف المعلقة</span>
            </div>
          </div>

          <div className="mt-4 flex items-center justify-between text-xs sm:text-sm">
            <span style={{ color: 'var(--text-muted)' }}>صافي الربح المحقق:</span>
            <span
              className="font-extrabold tabular-nums"
              style={{ color: netProfit >= 0 ? '#10b981' : '#ef4444' }}
            >
              {formatMoney(netProfit)}
            </span>
          </div>
        </section>

        <section
          className="theme-card lg:col-span-6 rounded-xl border p-5 stagger-item"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-subtle)',
            animationDelay: '300ms',
          }}
        >
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base sm:text-lg font-bold">أحدث تذاكر الطلبات والشحن</h2>
            <button
              type="button"
              onClick={() => onNavigate('orders')}
              className="text-xs font-semibold hover:underline cursor-pointer"
              style={{ color: 'var(--primary)' }}
            >
              عرض الكل
            </button>
          </div>

          {recentOrders.length === 0 ? (
            <div className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
              لا توجد تذاكر طلبات مسجلة حتى الآن.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs sm:text-sm">
                <thead>
                  <tr className="border-b text-right" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                    <th className="py-2 pl-2 font-semibold">الكود</th>
                    <th className="py-2 pl-2 font-semibold">العميل</th>
                    <th className="py-2 pl-2 font-semibold">المنتجات والكمية</th>
                    <th className="py-2 pl-2 font-semibold">الحالة</th>
                    <th className="py-2 font-semibold">الباقي</th>
                  </tr>
                </thead>
                <tbody>
                  {recentOrders.map((t) => {
                    const rem = Math.max(0, (Number(t.cost) || 0) - (Number(t.deposit) || 0));
                    return (
                      <tr
                        key={t.id}
                        className="border-b last:border-b-0 hover:bg-white/5 transition-colors"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <td className="py-2.5 pl-2 font-mono-num font-semibold" style={{ color: 'var(--primary)' }}>
                          {t.ticketNumber}
                        </td>
                        <td className="py-2.5 pl-2 font-semibold">{t.customerName}</td>
                        <td className="py-2.5 pl-2" style={{ color: 'var(--text-muted)' }}>
                          {t.model || t.deviceType} ({t.totalPieces || 0} ق)
                        </td>
                        <td className="py-2.5 pl-2 font-semibold">
                          <span
                            className={
                              t.status === 'تم التسليم'
                                ? 'text-emerald-400'
                                : t.status === 'لسه بيتسلم'
                                  ? 'text-cyan-400'
                                  : 'text-amber-400'
                            }
                          >
                            {t.status}
                          </span>
                        </td>
                        <td className="py-2.5 tabular-nums font-bold text-amber-400">
                          {t.postedToIncome ? 'مسددة' : formatMoney(rem)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {(lowMaterials.length > 0 || upcomingReminders.length > 0) && (
            <div className="mt-5 pt-4 border-t grid grid-cols-1 sm:grid-cols-2 gap-3" style={{ borderColor: 'var(--border-subtle)' }}>
              {lowMaterials.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-amber-400">
                      نواقص منتجات المحل ({lowMaterials.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('materials')}
                      className="text-[11px] hover:underline cursor-pointer"
                      style={{ color: 'var(--primary)' }}
                    >
                      المخزن
                    </button>
                  </div>
                  <div className="text-[11px] space-y-1" style={{ color: 'var(--text-muted)' }}>
                    {lowMaterials.slice(0, 2).map((p) => (
                      <div key={p.id} className="flex items-center justify-between">
                        <span className="truncate">{p.name}</span>
                        <span className="tabular-nums text-amber-400 font-semibold">
                          {p.quantity} {p.unit || ''}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {upcomingReminders.length > 0 && (
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-xs font-bold text-cyan-400">
                      أقرب التنبيهات ({upcomingReminders.length})
                    </span>
                    <button
                      type="button"
                      onClick={() => onNavigate('tasks')}
                      className="text-[11px] hover:underline cursor-pointer"
                      style={{ color: 'var(--primary)' }}
                    >
                      عرض الكل
                    </button>
                  </div>
                  <div className="text-[11px] space-y-1" style={{ color: 'var(--text-muted)' }}>
                    {upcomingReminders.slice(0, 2).map((r) => (
                      <div key={r.id} className="flex items-center justify-between gap-2">
                        <span className="truncate">{r.title}</span>
                        <span className="font-mono-num text-cyan-300 shrink-0">{r.time}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
