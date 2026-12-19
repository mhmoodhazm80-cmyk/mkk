import { useMemo, useState, type FormEvent } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Building2,
  CheckCircle2,
  HandCoins,
  Layers,
  MapPin,
  MessageCircle,
  Package,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  AccountRole,
  Warehouse,
  WarehouseTx,
  WarehouseTxType,
} from '../types/elgenius';
import { formatMoney, todayISO, uid } from '../utils/storage';
import { PrintExportMenu } from './PrintExportMenu';

interface WarehousesViewProps {
  warehouses: Warehouse[];
  transactions: WarehouseTx[];
  watermark: boolean;
  appName?: string;
  appSubtitle?: string;
  customLogo?: string;
  onSaveWarehouses: (warehouses: Warehouse[]) => void;
  onSaveTransactions: (txs: WarehouseTx[]) => void;
  onOpenWhatsApp?: (name: string, phone: string, message?: string) => void;
  onRequestConfirm: (title: string, message: string, onConfirm: () => void) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

interface WarehouseSummary {
  takenValue: number;
  givenValue: number;
  paidToThem: number;
  receivedFromThem: number;
  /** Positive = عليا له (له عندي) | Negative = عاوز منه (لي عنده) */
  netBalance: number;
  txCount: number;
}

const ACCOUNT_ROLES: AccountRole[] = [
  'مورد ألعاب سحرية',
  'عميل جملة',
  'شركة شحن',
  'متجر شريك',
];

const TX_META: Record<
  WarehouseTxType,
  {
    label: string;
    shortLabel: string;
    isGoods: boolean;
    color: string;
    signText: string;
  }
> = {
  taken_from: {
    label: 'أخدت منه بضاعة / ألعاب',
    shortLabel: 'أخدت منه',
    isGoods: true,
    color: '#f59e0b',
    signText: 'يزوّد حسابه عندي (له عندي)',
  },
  given_to: {
    label: 'سلّمته ألعاب / شحنات',
    shortLabel: 'أخد مني',
    isGoods: true,
    color: '#06b6d4',
    signText: 'يزوّد اللي عاوزه منه (لي عنده)',
  },
  paid_to: {
    label: 'دفعت له فلوس / دفعة',
    shortLabel: 'دفعت له',
    isGoods: false,
    color: '#10b981',
    signText: 'ينقص اللي عليا له',
  },
  received_from: {
    label: 'استلمت منه تحصيل / تحويل',
    shortLabel: 'استلمت منه',
    isGoods: false,
    color: '#38bdf8',
    signText: 'ينقص اللي عاوزه منه',
  },
};

function computeSummary(w: Warehouse, txs: WarehouseTx[]): WarehouseSummary {
  let takenValue = 0;
  let givenValue = 0;
  let paidToThem = 0;
  let receivedFromThem = 0;

  for (const tx of txs) {
    const val = Number(tx.total) || 0;
    if (tx.type === 'taken_from') takenValue += val;
    else if (tx.type === 'given_to') givenValue += val;
    else if (tx.type === 'paid_to') paidToThem += val;
    else if (tx.type === 'received_from') receivedFromThem += val;
  }

  const opening = Number(w.openingBalance) || 0;
  const netBalance =
    opening + (takenValue - paidToThem) - (givenValue - receivedFromThem);

  return {
    takenValue,
    givenValue,
    paidToThem,
    receivedFromThem,
    netBalance,
    txCount: txs.length,
  };
}

function formatBalanceBadge(net: number): {
  title: string;
  amountText: string;
  color: string;
} {
  if (Math.abs(net) < 0.01) {
    return {
      title: 'حساب متصفر',
      amountText: '0 ج.م',
      color: '#94a3b8',
    };
  }
  if (net > 0) {
    return {
      title: 'عليا له (له عندي)',
      amountText: formatMoney(net),
      color: '#f59e0b',
    };
  }
  return {
    title: 'عاوز منه (لي عنده)',
    amountText: formatMoney(Math.abs(net)),
    color: '#10b981',
  };
}

export function WarehousesView({
  warehouses,
  transactions,
  watermark,
  appName,
  appSubtitle,
  customLogo,
  onSaveWarehouses,
  onSaveTransactions,
  onOpenWhatsApp,
  onRequestConfirm,
  onNotify,
}: WarehousesViewProps) {
  const [selectedId, setSelectedId] = useState<string>(
    () => warehouses[0]?.id || ''
  );
  const [whSearch, setWhSearch] = useState('');
  const [whFilter, setWhFilter] = useState<'all' | 'owe_them' | 'they_owe' | 'settled'>('all');
  const [activeTab, setActiveTab] = useState<'ledger' | 'items'>('ledger');
  const [txSearch, setTxSearch] = useState('');

  // Account add/edit modal
  const [whModalOpen, setWhModalOpen] = useState(false);
  const [editingWhId, setEditingWhId] = useState<string | null>(null);
  const [whName, setWhName] = useState('');
  const [whRole, setWhRole] = useState<AccountRole>('مورد ألعاب سحرية');
  const [whPhone, setWhPhone] = useState('');
  const [whLocation, setWhLocation] = useState('');
  const [whOpeningType, setWhOpeningType] = useState<'none' | 'owe_them' | 'they_owe'>('none');
  const [whOpeningAmount, setWhOpeningAmount] = useState('0');
  const [whNotes, setWhNotes] = useState('');

  // Quick inline transaction entry bar
  const [txType, setTxType] = useState<WarehouseTxType>('given_to');
  const [txItemName, setTxItemName] = useState('');
  const [txQty, setTxQty] = useState('1');
  const [txUnitPrice, setTxUnitPrice] = useState('');
  const [txDirectAmount, setTxDirectAmount] = useState('');
  const [txDate, setTxDate] = useState(todayISO());
  const [txNotes, setTxNotes] = useState('');

  const [editingTx, setEditingTx] = useState<WarehouseTx | null>(null);

  const summaryByWarehouse = useMemo(() => {
    const map = new Map<string, WarehouseSummary>();
    for (const w of warehouses) {
      const wTxs = transactions.filter((t) => t.warehouseId === w.id);
      map.set(w.id, computeSummary(w, wTxs));
    }
    return map;
  }, [warehouses, transactions]);

  const globalTotals = useMemo(() => {
    let totalOweThem = 0;
    let totalTheyOwe = 0;
    for (const w of warehouses) {
      const s = summaryByWarehouse.get(w.id);
      if (!s) continue;
      if (s.netBalance > 0) totalOweThem += s.netBalance;
      else if (s.netBalance < 0) totalTheyOwe += Math.abs(s.netBalance);
    }
    return {
      totalOweThem,
      totalTheyOwe,
      netPosition: totalTheyOwe - totalOweThem,
    };
  }, [warehouses, summaryByWarehouse]);

  const filteredWarehouses = useMemo(() => {
    const q = whSearch.trim().toLowerCase();
    return warehouses.filter((w) => {
      const sum = summaryByWarehouse.get(w.id);
      const net = sum?.netBalance || 0;
      if (whFilter === 'owe_them' && net <= 0.01) return false;
      if (whFilter === 'they_owe' && net >= -0.01) return false;
      if (whFilter === 'settled' && Math.abs(net) >= 0.01) return false;
      if (!q) return true;
      return (
        w.name.toLowerCase().includes(q) ||
        (w.role || '').toLowerCase().includes(q) ||
        (w.phone || '').toLowerCase().includes(q) ||
        (w.location || '').toLowerCase().includes(q)
      );
    });
  }, [warehouses, summaryByWarehouse, whSearch, whFilter]);

  const activeWarehouse = useMemo(
    () =>
      warehouses.find((w) => w.id === selectedId) ||
      filteredWarehouses[0] ||
      warehouses[0] ||
      null,
    [warehouses, filteredWarehouses, selectedId]
  );

  const activeSummary = useMemo(() => {
    if (!activeWarehouse) return null;
    return summaryByWarehouse.get(activeWarehouse.id) || null;
  }, [activeWarehouse, summaryByWarehouse]);

  const ledgerRows = useMemo(() => {
    if (!activeWarehouse) return [];
    const list = transactions
      .filter((t) => t.warehouseId === activeWarehouse.id)
      .sort((a, b) => {
        const da = a.date ? new Date(a.date).getTime() : 0;
        const db = b.date ? new Date(b.date).getTime() : 0;
        if (da !== db) return da - db;
        return (a.createdAt || 0) - (b.createdAt || 0);
      });

    let running = Number(activeWarehouse.openingBalance) || 0;
    const withRunning = list.map((tx) => {
      const val = Number(tx.total) || 0;
      if (tx.type === 'taken_from') running += val;
      else if (tx.type === 'paid_to') running -= val;
      else if (tx.type === 'given_to') running -= val;
      else if (tx.type === 'received_from') running += val;
      return { tx, runningAfter: running };
    });

    const q = txSearch.trim().toLowerCase();
    const reversed = [...withRunning].reverse();
    if (!q) return reversed;
    return reversed.filter(
      ({ tx }) =>
        tx.itemName.toLowerCase().includes(q) ||
        (tx.notes || '').toLowerCase().includes(q) ||
        TX_META[tx.type].label.includes(q)
    );
  }, [activeWarehouse, transactions, txSearch]);

  const itemSummaryRows = useMemo(() => {
    if (!activeWarehouse) return [];
    const map = new Map<
      string,
      {
        itemName: string;
        takenQty: number;
        takenVal: number;
        givenQty: number;
        givenVal: number;
      }
    >();

    for (const tx of transactions) {
      if (tx.warehouseId !== activeWarehouse.id) continue;
      if (tx.type !== 'taken_from' && tx.type !== 'given_to') continue;
      const key = tx.itemName.trim();
      const cur = map.get(key) || {
        itemName: key,
        takenQty: 0,
        takenVal: 0,
        givenQty: 0,
        givenVal: 0,
      };
      if (tx.type === 'taken_from') {
        cur.takenQty += Number(tx.quantity) || 0;
        cur.takenVal += Number(tx.total) || 0;
      } else {
        cur.givenQty += Number(tx.quantity) || 0;
        cur.givenVal += Number(tx.total) || 0;
      }
      map.set(key, cur);
    }

    const q = txSearch.trim().toLowerCase();
    const arr = Array.from(map.values());
    if (!q) return arr;
    return arr.filter((r) => r.itemName.toLowerCase().includes(q));
  }, [activeWarehouse, transactions, txSearch]);

  const itemSuggestions = useMemo(() => {
    const set = new Set<string>();
    for (const tx of transactions) {
      if (TX_META[tx.type].isGoods && tx.itemName) set.add(tx.itemName);
    }
    return Array.from(set);
  }, [transactions]);

  const openAddWarehouse = () => {
    setEditingWhId(null);
    setWhName('');
    setWhRole('مورد ألعاب سحرية');
    setWhPhone('');
    setWhLocation('');
    setWhOpeningType('none');
    setWhOpeningAmount('0');
    setWhNotes('');
    setWhModalOpen(true);
  };

  const openEditWarehouse = (w: Warehouse) => {
    setEditingWhId(w.id);
    setWhName(w.name);
    setWhRole(w.role || 'مورد ألعاب سحرية');
    setWhPhone(w.phone);
    setWhLocation(w.location);
    if (w.openingBalance > 0) {
      setWhOpeningType('owe_them');
      setWhOpeningAmount(String(w.openingBalance));
    } else if (w.openingBalance < 0) {
      setWhOpeningType('they_owe');
      setWhOpeningAmount(String(Math.abs(w.openingBalance)));
    } else {
      setWhOpeningType('none');
      setWhOpeningAmount('0');
    }
    setWhNotes(w.notes);
    setWhModalOpen(true);
  };

  const handleSaveWarehouse = (e: FormEvent) => {
    e.preventDefault();
    if (!whName.trim()) {
      onNotify('error', 'يرجى كتابة اسم المورد أو شركة الشحن أو عميل الجملة');
      return;
    }

    const rawAmt = Math.max(0, Number(whOpeningAmount) || 0);
    const openingBalance =
      whOpeningType === 'owe_them'
        ? rawAmt
        : whOpeningType === 'they_owe'
          ? -rawAmt
          : 0;

    if (editingWhId) {
      onSaveWarehouses(
        warehouses.map((w) =>
          w.id === editingWhId
            ? {
                ...w,
                name: whName.trim(),
                role: whRole,
                phone: whPhone.trim(),
                location: whLocation.trim(),
                openingBalance,
                notes: whNotes.trim(),
              }
            : w
        )
      );
      onNotify('success', 'تم تحديث بيانات الحساب بنجاح');
    } else {
      const created: Warehouse = {
        id: uid('wh'),
        name: whName.trim(),
        role: whRole,
        phone: whPhone.trim(),
        location: whLocation.trim(),
        openingBalance,
        notes: whNotes.trim(),
        createdAt: Date.now(),
      };
      onSaveWarehouses([created, ...warehouses]);
      setSelectedId(created.id);
      onNotify('success', `تمت إضافة "${created.name}" لقائمة الحسابات`);
    }
    setWhModalOpen(false);
  };

  const handleDeleteWarehouse = (w: Warehouse) => {
    onRequestConfirm(
      'حذف حساب مكتب / مورد',
      `هل تريد حذف "${w.name}" وجميع حركاته المالية المسجلة نهائياً؟`,
      () => {
        const remaining = warehouses.filter((x) => x.id !== w.id);
        onSaveWarehouses(remaining);
        onSaveTransactions(transactions.filter((t) => t.warehouseId !== w.id));
        if (selectedId === w.id) setSelectedId(remaining[0]?.id || '');
        onNotify('success', 'تم حذف الحساب وكل حركاته');
      }
    );
  };

  const isGoodsMode = TX_META[txType].isGoods;
  const computedTotal = isGoodsMode
    ? (Number(txQty) || 0) * (Number(txUnitPrice) || 0)
    : Number(txDirectAmount) || 0;

  const handleAddTx = (e: FormEvent) => {
    e.preventDefault();
    if (!activeWarehouse) {
      onNotify('error', 'أضف مكتباً أو تاجراً أولاً لتسجيل الحركات');
      return;
    }

    const qty = isGoodsMode ? Math.max(0.01, Number(txQty) || 1) : 1;
    const unitPrice = isGoodsMode ? Math.max(0, Number(txUnitPrice) || 0) : computedTotal;
    const total = isGoodsMode ? qty * unitPrice : Math.max(0, Number(txDirectAmount) || 0);

    if (total <= 0) {
      onNotify('error', 'يرجى إدخال مبلغ أو سعر صحيح أكبر من صفر');
      return;
    }

    const itemName =
      txItemName.trim() ||
      (txType === 'paid_to'
        ? 'دفعة نقدية / تحويل له'
        : txType === 'received_from'
          ? 'تحصيل دفعة / تحويل منه'
          : 'طلبية ملابس / خامات');

    const newTx: WarehouseTx = {
      id: uid('wtx'),
      warehouseId: activeWarehouse.id,
      type: txType,
      itemName,
      quantity: qty,
      unitPrice,
      total,
      date: txDate || todayISO(),
      notes: txNotes.trim(),
      createdAt: Date.now(),
    };

    onSaveTransactions([newTx, ...transactions]);
    setTxItemName('');
    setTxQty('1');
    setTxUnitPrice('');
    setTxDirectAmount('');
    setTxNotes('');
    onNotify('success', `تم تسجيل "${TX_META[txType].label}" بمبلغ ${formatMoney(total)}`);
  };

  const handleQuickSettle = () => {
    if (!activeWarehouse || !activeSummary) return;
    const net = activeSummary.netBalance;
    if (Math.abs(net) < 0.01) {
      onNotify('success', 'الحساب متصفر بالفعل');
      return;
    }
    const settleType: WarehouseTxType = net > 0 ? 'paid_to' : 'received_from';
    const amount = Math.abs(net);
    const label =
      net > 0
        ? `دفع ${formatMoney(amount)} لتصفية الحساب المستحق لـ "${activeWarehouse.name}"`
        : `استلام ${formatMoney(amount)} من "${activeWarehouse.name}" لتصفية حسابه`;

    onRequestConfirm('تصفية حساب المكتب بالكامل', `هل تريد تسجيل حركة ${label}؟`, () => {
      const settleTx: WarehouseTx = {
        id: uid('wtx'),
        warehouseId: activeWarehouse.id,
        type: settleType,
        itemName: 'تصفية حساب بالكامل',
        quantity: 1,
        unitPrice: amount,
        total: amount,
        date: todayISO(),
        notes: 'تصفية رصيد الحساب تلقائياً',
        createdAt: Date.now(),
      };
      onSaveTransactions([settleTx, ...transactions]);
      onNotify('success', 'تم تصفية الحساب بنجاح وإغلاق الرصيد إلى 0 ج.م');
    });
  };

  const handleDeleteTx = (tx: WarehouseTx) => {
    onRequestConfirm(
      'حذف حركة حساب',
      `هل أنت متأكد من حذف حركة "${tx.itemName}" بقيمة ${formatMoney(tx.total)}؟`,
      () => {
        onSaveTransactions(transactions.filter((t) => t.id !== tx.id));
        onNotify('success', 'تم حذف الحركة وتحديث الرصيد');
      }
    );
  };

  const handleSaveEditTx = (e: FormEvent) => {
    e.preventDefault();
    if (!editingTx) return;
    const isGoods = TX_META[editingTx.type].isGoods;
    const nextQty = isGoods ? Math.max(0.01, Number(editingTx.quantity) || 1) : 1;
    const nextPrice = isGoods
      ? Math.max(0, Number(editingTx.unitPrice) || 0)
      : Math.max(0, Number(editingTx.total) || 0);
    const nextTotal = isGoods ? nextQty * nextPrice : nextPrice;

    onSaveTransactions(
      transactions.map((t) =>
        t.id === editingTx.id
          ? {
              ...editingTx,
              quantity: nextQty,
              unitPrice: nextPrice,
              total: nextTotal,
            }
          : t
      )
    );
    setEditingTx(null);
    onNotify('success', 'تم تعديل الحركة وإعادة احتساب الرصيد');
  };

  const buildWhatsAppStatement = () => {
    if (!activeWarehouse || !activeSummary) return '';
    const bal = formatBalanceBadge(activeSummary.netBalance);
    return (
      `تحياتنا ${activeWarehouse.name} 👋\n` +
      `ملخص الحساب في ${appName || 'مصطفى ماجك'}:\n` +
      `• إجمالي بضاعة/شحنات مسلّمة له: ${formatMoney(activeSummary.givenValue)}\n` +
      `• إجمالي توريدات/منتجات لنا: ${formatMoney(activeSummary.takenValue)}\n` +
      `• دفعات مدفوعة لكم: ${formatMoney(activeSummary.paidToThem)}\n` +
      `• تحصيلات مستلمة منكم: ${formatMoney(activeSummary.receivedFromThem)}\n` +
      `• صافي الرصيد: ${bal.title} (${bal.amountText})`
    );
  };

  return (
    <div className="space-y-5">
      {/* Header & Global KPI Summary */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold flex items-center gap-2">
            <Building2 className="w-6 h-6" style={{ color: 'var(--primary)' }} />
            <span>حسابات الموردين وشركات الشحن</span>
          </h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            تابع كل مورد ألعاب سحرية وشركة شحن وعميل جملة: بضاعة، تحصيلات شحن، ومدفوعات ورصيد تراكمي بدقة
          </p>
        </div>

        <button
          type="button"
          onClick={openAddWarehouse}
          className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-slate-950 cursor-pointer hover:brightness-110"
          style={{ backgroundColor: 'var(--primary)' }}
        >
          <Plus className="w-4 h-4" />
          <span>إضافة مورد / شركة شحن / عميل</span>
        </button>
      </div>

      {/* Global 4 Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div
          className="rounded-xl border p-4"
          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
            <span>عاوز من العملاء وشركات الشحن (لي بره)</span>
            <ArrowDownLeft className="w-4 h-4 text-emerald-400" />
          </div>
          <div className="text-xl sm:text-2xl font-extrabold tabular-nums text-emerald-400 mt-1.5">
            {formatMoney(globalTotals.totalTheyOwe)}
          </div>
          <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
            تحصيلات منتظرة من شركات الشحن وعملاء الجملة
          </div>
        </div>

        <div
          className="rounded-xl border p-4"
          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
            <span>عليا للموردين (له عندي)</span>
            <ArrowUpRight className="w-4 h-4 text-amber-400" />
          </div>
          <div className="text-xl sm:text-2xl font-extrabold tabular-nums text-amber-400 mt-1.5">
            {formatMoney(globalTotals.totalOweThem)}
          </div>
          <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
            مستحقات موردين الألعاب السحرية والخدع
          </div>
        </div>

        <div
          className="rounded-xl border p-4"
          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
            <span>صافي الموقف مع السوق</span>
            <HandCoins className="w-4 h-4" style={{ color: 'var(--primary)' }} />
          </div>
          <div
            className="text-xl sm:text-2xl font-extrabold tabular-nums mt-1.5"
            style={{ color: globalTotals.netPosition >= 0 ? '#10b981' : '#f59e0b' }}
          >
            {globalTotals.netPosition >= 0
              ? `لي +${formatMoney(globalTotals.netPosition)}`
              : `عليا -${formatMoney(Math.abs(globalTotals.netPosition))}`}
          </div>
          <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
            الفرق بين مستحقات المحل وما عليه
          </div>
        </div>

        <div
          className="rounded-xl border p-4"
          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
            <span>الحسابات المسجلة</span>
            <Layers className="w-4 h-4 text-cyan-400" />
          </div>
          <div className="text-xl sm:text-2xl font-extrabold tabular-nums mt-1.5">
            {warehouses.length} حساب
          </div>
          <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
            إجمالي الحركات المسجلة: {transactions.length}
          </div>
        </div>
      </div>

      {/* Master-Detail Split Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Right Column: List */}
        <aside
          className="lg:col-span-4 rounded-2xl border p-4 space-y-3"
          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="relative">
            <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={whSearch}
              onChange={(e) => setWhSearch(e.target.value)}
              placeholder="بحث باسم المكتب، التاجر، المنطقة..."
              className="w-full pr-9 pl-3 py-2 rounded-lg border text-xs sm:text-sm focus:outline-none focus:border-cyan-400"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            />
          </div>

          <div className="grid grid-cols-4 gap-1 text-[11px] font-bold">
            {(
              [
                { id: 'all', label: 'الكل' },
                { id: 'they_owe', label: 'عاوز منه' },
                { id: 'owe_them', label: 'عليا له' },
                { id: 'settled', label: 'متصفر' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setWhFilter(f.id)}
                className={`py-1.5 rounded-lg cursor-pointer transition-colors ${
                  whFilter === f.id ? 'text-slate-950' : 'hover:bg-white/5'
                }`}
                style={
                  whFilter === f.id
                    ? { backgroundColor: 'var(--primary)' }
                    : { color: 'var(--text-muted)' }
                }
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="space-y-2 max-h-[540px] overflow-y-auto pr-0.5">
            {filteredWarehouses.length === 0 ? (
              <div className="text-center py-8 text-xs" style={{ color: 'var(--text-muted)' }}>
                لا توجد حسابات مطابقة للبحث.
              </div>
            ) : (
              filteredWarehouses.map((w) => {
                const sum = summaryByWarehouse.get(w.id);
                const net = sum?.netBalance || 0;
                const badge = formatBalanceBadge(net);
                const isActive = activeWarehouse?.id === w.id;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => setSelectedId(w.id)}
                    className={`w-full text-right rounded-xl border p-3 transition-all cursor-pointer ${
                      isActive ? 'ring-2' : 'hover:bg-white/5'
                    }`}
                    style={{
                      backgroundColor: isActive ? 'var(--bg-panel-alt)' : 'var(--bg-input)',
                      borderColor: isActive ? 'var(--primary)' : 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-sm flex items-center gap-1.5">
                          <span>{w.name}</span>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-1">
                          {w.role && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 font-semibold">
                              {w.role}
                            </span>
                          )}
                          {w.location && (
                            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              {w.location}
                            </span>
                          )}
                        </div>
                      </div>
                      <span
                        className="text-xs font-extrabold tabular-nums shrink-0"
                        style={{ color: badge.color }}
                      >
                        {badge.amountText}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] mt-2" style={{ color: 'var(--text-muted)' }}>
                      <span>{badge.title}</span>
                      <span className="font-mono-num">{sum?.txCount || 0} حركة</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Left Column: Detail Workspace */}
        <div className="lg:col-span-8 space-y-4">
          {!activeWarehouse || !activeSummary ? (
            <div
              className="rounded-2xl border p-12 text-center space-y-3"
              style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
            >
              <Building2 className="w-12 h-12 mx-auto opacity-40" />
              <h2 className="text-lg font-bold">اختر مكتباً أو أضف حساباً جديداً للبدء</h2>
              <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>
                سجّل كل مورد ألعاب سحرية أو شركة شحن أو عميل جملة وتابع البضاعة والتحصيلات والرصيد التراكمي بدقة.
              </p>
              <button
                type="button"
                onClick={openAddWarehouse}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-sm font-bold text-slate-950 cursor-pointer"
                style={{ backgroundColor: 'var(--primary)' }}
              >
                <Plus className="w-4 h-4" />
                <span>إضافة أول حساب</span>
              </button>
            </div>
          ) : (
            <>
              <div
                className="rounded-2xl border p-5 space-y-4"
                style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-lg sm:text-xl font-extrabold">
                        {activeWarehouse.name}
                      </h2>
                      {activeWarehouse.role && (
                        <span className="text-xs px-2 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300 font-bold">
                          {activeWarehouse.role}
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => openEditWarehouse(activeWarehouse)}
                        className="p-1.5 rounded-lg hover:bg-white/10 text-cyan-400 cursor-pointer"
                        title="تعديل البيانات"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteWarehouse(activeWarehouse)}
                        className="p-1.5 rounded-lg hover:bg-white/10 text-rose-400 cursor-pointer"
                        title="حذف الحساب"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <div className="flex flex-wrap items-center gap-4 text-xs" style={{ color: 'var(--text-muted)' }}>
                      {activeWarehouse.phone && (
                        <span className="flex items-center gap-1 font-mono-num">
                          <Phone className="w-3.5 h-3.5" />
                          {activeWarehouse.phone}
                        </span>
                      )}
                      {activeWarehouse.location && (
                        <span className="flex items-center gap-1">
                          <MapPin className="w-3.5 h-3.5" />
                          {activeWarehouse.location}
                        </span>
                      )}
                      {activeWarehouse.notes && <span>• {activeWarehouse.notes}</span>}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <PrintExportMenu
                      onNotify={onNotify}
                      getPayload={() => ({
                        title: `كشف حساب: ${activeWarehouse.name}`,
                        filenameBase: `factory_account_${activeWarehouse.name}`,
                        watermark,
                        appName,
                        appSubtitle,
                        customLogo,
                        columns: [
                          { key: 'date', label: 'التاريخ' },
                          { key: 'typeLabel', label: 'نوع الحركة' },
                          { key: 'itemName', label: 'الصنف / البيان' },
                          { key: 'quantity', label: 'الكمية' },
                          { key: 'unitPrice', label: 'السعر' },
                          { key: 'total', label: 'الإجمالي' },
                          { key: 'running', label: 'الرصيد بعد الحركة' },
                          { key: 'notes', label: 'ملاحظات' },
                        ],
                        rows: ledgerRows.map(({ tx, runningAfter }) => ({
                          date: tx.date,
                          typeLabel: TX_META[tx.type].label,
                          itemName: tx.itemName,
                          quantity: TX_META[tx.type].isGoods ? tx.quantity : '—',
                          unitPrice: TX_META[tx.type].isGoods ? formatMoney(tx.unitPrice) : '—',
                          total: formatMoney(tx.total),
                          running:
                            Math.abs(runningAfter) < 0.01
                              ? 'متصفر'
                              : runningAfter > 0
                                ? `عليا له ${formatMoney(runningAfter)}`
                                : `عاوز منه ${formatMoney(Math.abs(runningAfter))}`,
                          notes: tx.notes || '—',
                        })),
                        totalsLabel: formatBalanceBadge(activeSummary.netBalance).title,
                        totalsValue: formatBalanceBadge(activeSummary.netBalance).amountText,
                        summaryRows: [
                          { label: 'أخدت منه خامات/شغل', value: formatMoney(activeSummary.takenValue) },
                          { label: 'سلّمته بالات/موديلات', value: formatMoney(activeSummary.givenValue) },
                          { label: 'دفعت له', value: formatMoney(activeSummary.paidToThem) },
                          { label: 'استلمت منه', value: formatMoney(activeSummary.receivedFromThem) },
                        ],
                      })}
                    />

                    {activeWarehouse.phone && (
                      <button
                        type="button"
                        onClick={() => {
                          if (onOpenWhatsApp) {
                            onOpenWhatsApp(
                              activeWarehouse.name,
                              activeWarehouse.phone,
                              buildWhatsAppStatement()
                            );
                          }
                        }}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold hover:bg-white/5 text-emerald-400 cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>واتساب كشف حساب</span>
                      </button>
                    )}

                    {Math.abs(activeSummary.netBalance) >= 0.01 && (
                      <button
                        type="button"
                        onClick={handleQuickSettle}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold bg-emerald-400/15 text-emerald-400 border border-emerald-500/30 hover:bg-emerald-400/25 cursor-pointer"
                      >
                        <CheckCircle2 className="w-4 h-4" />
                        <span>تصفية الحساب</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* 5-Box Live Breakdown */}
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                  <div className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg-panel-alt)', borderColor: 'var(--border-subtle)' }}>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>أخدت منه (خام/شغل)</div>
                    <div className="text-sm sm:text-base font-extrabold tabular-nums text-amber-400 mt-1">
                      {formatMoney(activeSummary.takenValue)}
                    </div>
                  </div>
                  <div className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg-panel-alt)', borderColor: 'var(--border-subtle)' }}>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>أخد مني (بضاعة)</div>
                    <div className="text-sm sm:text-base font-extrabold tabular-nums text-cyan-400 mt-1">
                      {formatMoney(activeSummary.givenValue)}
                    </div>
                  </div>
                  <div className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg-panel-alt)', borderColor: 'var(--border-subtle)' }}>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>دفعت له (نقدي)</div>
                    <div className="text-sm sm:text-base font-extrabold tabular-nums text-emerald-400 mt-1">
                      {formatMoney(activeSummary.paidToThem)}
                    </div>
                  </div>
                  <div className="rounded-xl border p-3" style={{ backgroundColor: 'var(--bg-panel-alt)', borderColor: 'var(--border-subtle)' }}>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>استلمت منه (نقدي)</div>
                    <div className="text-sm sm:text-base font-extrabold tabular-nums text-sky-400 mt-1">
                      {formatMoney(activeSummary.receivedFromThem)}
                    </div>
                  </div>
                  <div
                    className="col-span-2 sm:col-span-1 rounded-xl border p-3"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--primary) 10%, var(--bg-panel-alt))',
                      borderColor: formatBalanceBadge(activeSummary.netBalance).color,
                    }}
                  >
                    <div className="text-[11px] font-bold" style={{ color: formatBalanceBadge(activeSummary.netBalance).color }}>
                      {formatBalanceBadge(activeSummary.netBalance).title}
                    </div>
                    <div
                      className="text-base sm:text-lg font-extrabold tabular-nums mt-0.5"
                      style={{ color: formatBalanceBadge(activeSummary.netBalance).color }}
                    >
                      {formatBalanceBadge(activeSummary.netBalance).amountText}
                    </div>
                  </div>
                </div>
              </div>

              {/* Quick Inline Movement Entry Bar */}
              <form
                onSubmit={handleAddTx}
                className="rounded-2xl border p-4 space-y-3"
                style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                    تسجيل حركة سريعة مع «{activeWarehouse.name}»
                  </div>
                  <div className="text-[11px] font-semibold" style={{ color: TX_META[txType].color }}>
                    {TX_META[txType].signText}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {(
                    [
                      { id: 'given_to', icon: ArrowUpRight },
                      { id: 'received_from', icon: HandCoins },
                      { id: 'taken_from', icon: Package },
                      { id: 'paid_to', icon: Banknote },
                    ] as const
                  ).map((m) => {
                    const meta = TX_META[m.id];
                    const Icon = m.icon;
                    const active = txType === m.id;
                    return (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => setTxType(m.id)}
                        className="flex items-center justify-center gap-1.5 py-2 px-2.5 rounded-xl border text-xs font-bold transition-all cursor-pointer"
                        style={
                          active
                            ? {
                                backgroundColor: meta.color,
                                borderColor: meta.color,
                                color: '#020617',
                              }
                            : {
                                backgroundColor: 'var(--bg-panel-alt)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-main)',
                              }
                        }
                      >
                        <Icon className="w-3.5 h-3.5 shrink-0" />
                        <span>{meta.shortLabel}</span>
                      </button>
                    );
                  })}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                  <div className={isGoodsMode ? 'sm:col-span-4' : 'sm:col-span-5'}>
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                      {isGoodsMode ? 'المنتج / الشحنة' : 'بيان الدفعة'}
                    </label>
                    <input
                      type="text"
                      list="wh-items-list"
                      value={txItemName}
                      onChange={(e) => setTxItemName(e.target.value)}
                      placeholder={
                        isGoodsMode
                          ? 'مثال: كوتشينة بايسيكل أو تحصيل شحنات الأسبوع'
                          : 'دفعة نقدية / تحويل انستاباي'
                      }
                      className="w-full px-3 py-2 rounded-lg border text-xs sm:text-sm"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    />
                    <datalist id="wh-items-list">
                      {itemSuggestions.map((item) => (
                        <option key={item} value={item} />
                      ))}
                    </datalist>
                  </div>

                  {isGoodsMode ? (
                    <>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                          الكمية
                        </label>
                        <input
                          type="number"
                          min="0.1"
                          step="any"
                          value={txQty}
                          onChange={(e) => setTxQty(e.target.value)}
                          className="w-full px-2.5 py-2 rounded-lg border text-xs sm:text-sm tabular-nums"
                          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                          سعر الوحدة
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={txUnitPrice}
                          onChange={(e) => setTxUnitPrice(e.target.value)}
                          placeholder="0"
                          required
                          className="w-full px-2.5 py-2 rounded-lg border text-xs sm:text-sm tabular-nums"
                          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                        />
                      </div>
                    </>
                  ) : (
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                        المبلغ (ج.م)
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={txDirectAmount}
                        onChange={(e) => setTxDirectAmount(e.target.value)}
                        placeholder="0"
                        required
                        className="w-full px-3 py-2 rounded-lg border text-xs sm:text-sm tabular-nums"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      />
                    </div>
                  )}

                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                      التاريخ
                    </label>
                    <input
                      type="date"
                      value={txDate}
                      onChange={(e) => setTxDate(e.target.value)}
                      className="w-full px-2 py-2 rounded-lg border text-xs font-mono-num"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    />
                  </div>

                  <div className="sm:col-span-2">
                    <button
                      type="submit"
                      className="w-full py-2 px-3 rounded-lg text-xs sm:text-sm font-extrabold text-slate-950 cursor-pointer hover:brightness-110"
                      style={{ backgroundColor: TX_META[txType].color }}
                    >
                      تسجيل ({formatMoney(computedTotal)})
                    </button>
                  </div>
                </div>

                <div>
                  <input
                    type="text"
                    value={txNotes}
                    onChange={(e) => setTxNotes(e.target.value)}
                    placeholder="ملاحظة سريعة على الحركة (اختياري)..."
                    className="w-full px-3 py-1.5 rounded-lg border text-xs"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              </form>

              {/* Tabs: Full Ledger vs Items Summary */}
              <div
                className="rounded-2xl border overflow-hidden"
                style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
              >
                <div
                  className="p-3.5 border-b flex flex-wrap items-center justify-between gap-3"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-panel-alt)' }}
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setActiveTab('ledger')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        activeTab === 'ledger' ? 'text-slate-950' : 'hover:bg-white/5'
                      }`}
                      style={
                        activeTab === 'ledger'
                          ? { backgroundColor: 'var(--primary)' }
                          : { color: 'var(--text-muted)' }
                      }
                    >
                      كشف الحساب والحركات ({ledgerRows.length})
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveTab('items')}
                      className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                        activeTab === 'items' ? 'text-slate-950' : 'hover:bg-white/5'
                      }`}
                      style={
                        activeTab === 'items'
                          ? { backgroundColor: 'var(--primary)' }
                          : { color: 'var(--text-muted)' }
                      }
                    >
                      ملخص الأصناف المتبادلة ({itemSummaryRows.length})
                    </button>
                  </div>

                  <div className="relative min-w-[200px]">
                    <Search className="w-3.5 h-3.5 absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                    <input
                      type="text"
                      value={txSearch}
                      onChange={(e) => setTxSearch(e.target.value)}
                      placeholder="فلترة بالصنف أو البيان..."
                      className="w-full pr-8 pl-2.5 py-1.5 rounded-lg border text-xs"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    />
                  </div>
                </div>

                {activeTab === 'ledger' ? (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs sm:text-sm">
                      <thead>
                        <tr
                          className="border-b text-right"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                        >
                          <th className="py-2.5 px-3 font-semibold">الحركة</th>
                          <th className="py-2.5 px-3 font-semibold">الصنف / البيان</th>
                          <th className="py-2.5 px-3 font-semibold">التفاصيل</th>
                          <th className="py-2.5 px-3 font-semibold">القيمة</th>
                          <th className="py-2.5 px-3 font-semibold">الرصيد التراكمي</th>
                          <th className="py-2.5 px-3 font-semibold">التاريخ</th>
                          <th className="py-2.5 px-3 font-semibold text-center">إجراء</th>
                        </tr>
                      </thead>
                      <tbody>
                        {ledgerRows.length === 0 ? (
                          <tr>
                            <td colSpan={7} className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                              لا توجد حركات مسجلة لهذا الحساب حتى الآن.
                            </td>
                          </tr>
                        ) : (
                          ledgerRows.map(({ tx, runningAfter }) => {
                            const meta = TX_META[tx.type];
                            const rBadge = formatBalanceBadge(runningAfter);
                            return (
                              <tr
                                key={tx.id}
                                className="border-b last:border-b-0 hover:bg-white/5"
                                style={{ borderColor: 'var(--border-subtle)' }}
                              >
                                <td className="py-2.5 px-3 font-bold whitespace-nowrap" style={{ color: meta.color }}>
                                  {meta.shortLabel}
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="font-semibold">{tx.itemName}</div>
                                  {tx.notes && (
                                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                      {tx.notes}
                                    </div>
                                  )}
                                </td>
                                <td className="py-2.5 px-3 tabular-nums whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
                                  {meta.isGoods
                                    ? `${tx.quantity} × ${formatMoney(tx.unitPrice)}`
                                    : 'نقدي / تحويل'}
                                </td>
                                <td className="py-2.5 px-3 font-bold tabular-nums whitespace-nowrap" style={{ color: meta.color }}>
                                  {formatMoney(tx.total)}
                                </td>
                                <td className="py-2.5 px-3 tabular-nums whitespace-nowrap">
                                  <span className="font-bold text-xs" style={{ color: rBadge.color }}>
                                    {Math.abs(runningAfter) < 0.01
                                      ? 'متصفر'
                                      : runningAfter > 0
                                        ? `عليا له ${formatMoney(runningAfter)}`
                                        : `عاوز منه ${formatMoney(Math.abs(runningAfter))}`}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 font-mono-num whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
                                  {tx.date}
                                </td>
                                <td className="py-2.5 px-3">
                                  <div className="flex items-center justify-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => setEditingTx({ ...tx })}
                                      className="p-1.5 rounded-lg hover:bg-white/10 text-cyan-400 cursor-pointer"
                                      title="تعديل"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleDeleteTx(tx)}
                                      className="p-1.5 rounded-lg hover:bg-white/10 text-rose-400 cursor-pointer"
                                      title="حذف"
                                    >
                                      <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-xs sm:text-sm">
                      <thead>
                        <tr
                          className="border-b text-right"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                        >
                          <th className="py-2.5 px-3 font-semibold">اسم الصنف / الموديل</th>
                          <th className="py-2.5 px-3 font-semibold">أخدت منه (كمية / قيمة)</th>
                          <th className="py-2.5 px-3 font-semibold">أخد مني (كمية / قيمة)</th>
                          <th className="py-2.5 px-3 font-semibold">صافي الكمية</th>
                        </tr>
                      </thead>
                      <tbody>
                        {itemSummaryRows.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                              لا توجد أصناف بضاعة متبادلة مسجلة بعد.
                            </td>
                          </tr>
                        ) : (
                          itemSummaryRows.map((row) => {
                            const diffQty = row.takenQty - row.givenQty;
                            return (
                              <tr
                                key={row.itemName}
                                className="border-b last:border-b-0 hover:bg-white/5"
                                style={{ borderColor: 'var(--border-subtle)' }}
                              >
                                <td className="py-2.5 px-3 font-bold">{row.itemName}</td>
                                <td className="py-2.5 px-3 tabular-nums text-amber-400">
                                  {row.takenQty} وحدة · {formatMoney(row.takenVal)}
                                </td>
                                <td className="py-2.5 px-3 tabular-nums text-cyan-400">
                                  {row.givenQty} وحدة · {formatMoney(row.givenVal)}
                                </td>
                                <td className="py-2.5 px-3 tabular-nums font-bold">
                                  {diffQty === 0
                                    ? 'متعادل (0)'
                                    : diffQty > 0
                                      ? `أخدت صافي +${diffQty}`
                                      : `سلّمت صافي +${Math.abs(diffQty)}`}
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Add/Edit Account Modal */}
      {whModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div
            className="w-full max-w-md rounded-2xl border p-6 shadow-2xl animate-[elgeniusFadeUp_0.2s_ease-out]"
            style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">
                {editingWhId ? 'تعديل بيانات الحساب' : 'إضافة مكتب / تاجر / مورد جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setWhModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveWarehouse} className="space-y-3.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    اسم المورد / شركة الشحن / العميل *
                  </label>
                  <input
                    type="text"
                    required
                    value={whName}
                    onChange={(e) => setWhName(e.target.value)}
                    placeholder="مثال: بوسطة للشحن / مورد الألعاب السحرية"
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    التصنيف
                  </label>
                  <select
                    value={whRole}
                    onChange={(e) => setWhRole(e.target.value as AccountRole)}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  >
                    {ACCOUNT_ROLES.map((r) => (
                      <option key={r} value={r}>
                        {r}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    رقم الهاتف / الواتساب
                  </label>
                  <input
                    type="tel"
                    value={whPhone}
                    onChange={(e) => setWhPhone(e.target.value)}
                    placeholder="010xxxxxxxx"
                    className="w-full px-3 py-2 rounded-lg border text-sm font-mono-num"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    المنطقة / العنوان
                  </label>
                  <input
                    type="text"
                    value={whLocation}
                    onChange={(e) => setWhLocation(e.target.value)}
                    placeholder="الموسكي / العتبة / شبرا الخيمة"
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    رصيد افتتاحي سابق
                  </label>
                  <select
                    value={whOpeningType}
                    onChange={(e) =>
                      setWhOpeningType(
                        e.target.value as 'none' | 'owe_them' | 'they_owe'
                      )
                    }
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  >
                    <option value="none">صفر (بداية جديدة)</option>
                    <option value="they_owe">عاوز منه (لي عنده)</option>
                    <option value="owe_them">عليا له (له عندي)</option>
                  </select>
                </div>
                {whOpeningType !== 'none' && (
                  <div>
                    <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                      المبلغ الافتتاحي (ج.م)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={whOpeningAmount}
                      onChange={(e) => setWhOpeningAmount(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border text-sm tabular-nums"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    />
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  ملاحظات
                </label>
                <input
                  type="text"
                  value={whNotes}
                  onChange={(e) => setWhNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setWhModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-sm font-semibold border hover:bg-white/5 cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg text-sm font-bold text-slate-950 cursor-pointer"
                  style={{ backgroundColor: 'var(--primary)' }}
                >
                  حفظ الحساب
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Edit Transaction Modal */}
      {editingTx && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div
            className="w-full max-w-md rounded-2xl border p-6 shadow-2xl"
            style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">تعديل حركة الحساب</h3>
              <button
                type="button"
                onClick={() => setEditingTx(null)}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEditTx} className="space-y-3">
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  نوع الحركة
                </label>
                <select
                  value={editingTx.type}
                  onChange={(e) =>
                    setEditingTx({
                      ...editingTx,
                      type: e.target.value as WarehouseTxType,
                    })
                  }
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                >
                  {Object.entries(TX_META).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  الصنف / البيان
                </label>
                <input
                  type="text"
                  required
                  value={editingTx.itemName}
                  onChange={(e) =>
                    setEditingTx({ ...editingTx, itemName: e.target.value })
                  }
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                />
              </div>
              {TX_META[editingTx.type].isGoods ? (
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                      الكمية
                    </label>
                    <input
                      type="number"
                      min="0.1"
                      step="any"
                      value={editingTx.quantity}
                      onChange={(e) =>
                        setEditingTx({
                          ...editingTx,
                          quantity: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border text-sm tabular-nums"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                      سعر الوحدة
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={editingTx.unitPrice}
                      onChange={(e) =>
                        setEditingTx({
                          ...editingTx,
                          unitPrice: Number(e.target.value) || 0,
                        })
                      }
                      className="w-full px-3 py-2 rounded-lg border text-sm tabular-nums"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    />
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    المبلغ (ج.م)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={editingTx.total}
                    onChange={(e) =>
                      setEditingTx({
                        ...editingTx,
                        total: Number(e.target.value) || 0,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border text-sm tabular-nums"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    التاريخ
                  </label>
                  <input
                    type="date"
                    value={editingTx.date}
                    onChange={(e) =>
                      setEditingTx({ ...editingTx, date: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border text-sm font-mono-num"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    ملاحظات
                  </label>
                  <input
                    type="text"
                    value={editingTx.notes}
                    onChange={(e) =>
                      setEditingTx({ ...editingTx, notes: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              </div>
              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingTx(null)}
                  className="px-4 py-2 rounded-lg text-sm font-semibold border hover:bg-white/5 cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg text-sm font-bold text-slate-950 cursor-pointer"
                  style={{ backgroundColor: 'var(--primary)' }}
                >
                  حفظ التعديل
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
