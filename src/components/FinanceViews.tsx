import { useMemo, useState, type FormEvent } from 'react';
import { Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import type {
  AdvanceRecord,
  AdvanceStatus,
  ExpenseCategory,
  ExpenseRecord,
  IncomeRecord,
  PaymentMethod,
} from '../types/elgenius';
import { formatMoney, sortByDateDesc, todayISO, uid } from '../utils/storage';
import { PrintExportMenu } from './PrintExportMenu';

const PAYMENT_METHODS: PaymentMethod[] = [
  'انستاباي',
  'فودافون كاش',
  'نقدي',
  'تحويل بنكي',
];

const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'شراء بضاعة وألعاب',
  'مصاريف شحن وتغليف',
  'إعلانات وتسويق',
  'كهرباء وإيجار المحل',
  'أجور عمال',
  'شحن ونقل',
  'أخرى',
];

const ADVANCE_STATUSES: AdvanceStatus[] = ['معلقة', 'مسددة'];

interface BrandProps {
  appName?: string;
  appSubtitle?: string;
  customLogo?: string;
}

/* ==================== INCOME VIEW ==================== */
interface IncomeViewProps extends BrandProps {
  records: IncomeRecord[];
  watermark: boolean;
  onSave: (records: IncomeRecord[]) => void;
  onRequestConfirm: (title: string, message: string, onConfirm: () => void) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function IncomeView({
  records,
  watermark,
  appName,
  appSubtitle,
  customLogo,
  onSave,
  onRequestConfirm,
  onNotify,
}: IncomeViewProps) {
  const [search, setSearch] = useState('');
  const [methodFilter, setMethodFilter] = useState('الكل');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('نقدي');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortByDateDesc(records).filter((r) => {
      if (methodFilter !== 'الكل' && r.paymentMethod !== methodFilter) return false;
      if (!q) return true;
      return (
        r.description.toLowerCase().includes(q) ||
        r.paymentMethod.toLowerCase().includes(q)
      );
    });
  }, [records, search, methodFilter]);

  const totalIncome = useMemo(
    () => filtered.reduce((s, r) => s + (Number(r.amount) || 0), 0),
    [filtered]
  );

  const openAdd = () => {
    setEditingId(null);
    setDescription('');
    setAmount('');
    setDate(todayISO());
    setPaymentMethod('نقدي');
    setModalOpen(true);
  };

  const openEdit = (r: IncomeRecord) => {
    setEditingId(r.id);
    setDescription(r.description);
    setAmount(String(r.amount));
    setDate(r.date || todayISO());
    setPaymentMethod(r.paymentMethod);
    setModalOpen(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!description.trim() || !num || num <= 0) {
      onNotify('error', 'يرجى إدخال الوصف ومبلغ صحيح');
      return;
    }

    if (editingId) {
      onSave(
        records.map((r) =>
          r.id === editingId
            ? {
                ...r,
                description: description.trim(),
                amount: num,
                date,
                paymentMethod,
              }
            : r
        )
      );
      onNotify('success', 'تم تعديل سجل الدخل');
    } else {
      onSave([
        {
          id: uid('inc'),
          description: description.trim(),
          amount: num,
          date,
          paymentMethod,
          createdAt: Date.now(),
        },
        ...records,
      ]);
      onNotify('success', 'تمت إضافة الدخل بنجاح');
    }
    setModalOpen(false);
  };

  const handleDelete = (r: IncomeRecord) => {
    onRequestConfirm(
      'حذف سجل دخل',
      `هل أنت متأكد من حذف "${r.description}" بقيمة ${formatMoney(r.amount)}؟`,
      () => {
        onSave(records.filter((item) => item.id !== r.id));
        onNotify('success', 'تم حذف السجل');
      }
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold">سجل الدخل والتحصيل</h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            عدد العمليات: {filtered.length} · مجموع الدخل:{' '}
            <span className="tabular-nums font-bold text-emerald-400">
              {formatMoney(totalIncome)}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <PrintExportMenu
            onNotify={onNotify}
            getPayload={() => ({
              title: 'تقرير سجل الدخل والتحصيل',
              filenameBase: 'factory_income',
              watermark,
              appName,
              appSubtitle,
              customLogo,
              columns: [
                { key: 'description', label: 'الوصف' },
                { key: 'paymentMethod', label: 'طريقة الدفع' },
                { key: 'amount', label: 'المبلغ' },
                { key: 'date', label: 'التاريخ' },
              ],
              rows: filtered.map((r) => ({
                description: r.description,
                paymentMethod: r.paymentMethod,
                amount: formatMoney(r.amount),
                date: r.date,
              })),
              totalsLabel: 'مجموع الدخل',
              totalsValue: formatMoney(totalIncome),
            })}
          />
          <button
            type="button"
            onClick={openAdd}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة دخل / تحويل</span>
          </button>
        </div>
      </div>

      <div
        className="theme-card rounded-xl border p-3.5 flex flex-col sm:flex-row gap-3"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث في سجل الدخل..."
            className="w-full pr-9 pl-3 py-2 rounded-lg border text-sm"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
          />
        </div>
        <select
          value={methodFilter}
          onChange={(e) => setMethodFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border text-sm"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
        >
          <option value="الكل">كل طرق الدفع</option>
          {PAYMENT_METHODS.map((m) => (
            <option key={m} value={m}>
              {m}
            </option>
          ))}
        </select>
      </div>

      <div
        className="theme-card rounded-xl border overflow-hidden"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr
                className="border-b text-right"
                style={{
                  backgroundColor: 'var(--bg-panel-alt)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                <th className="py-3 px-3 font-semibold">الوصف</th>
                <th className="py-3 px-3 font-semibold">طريقة الدفع</th>
                <th className="py-3 px-3 font-semibold">المبلغ</th>
                <th className="py-3 px-3 font-semibold">التاريخ</th>
                <th className="py-3 px-3 font-semibold text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                    لا توجد سجلات دخل مطابقة.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr
                    key={r.id}
                    className="border-b last:border-b-0 hover:bg-white/5"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <td className="py-3 px-3 font-semibold">{r.description}</td>
                    <td className="py-3 px-3">{r.paymentMethod}</td>
                    <td className="py-3 px-3 tabular-nums font-bold text-emerald-400">
                      {formatMoney(r.amount)}
                    </td>
                    <td className="py-3 px-3 font-mono-num" style={{ color: 'var(--text-muted)' }}>
                      {r.date}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(r)}
                          className="p-1.5 rounded-lg hover:bg-white/10 text-cyan-400 cursor-pointer"
                          title="تعديل"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(r)}
                          className="p-1.5 rounded-lg hover:bg-white/10 text-rose-400 cursor-pointer"
                          title="حذف"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div
            className="w-full max-w-md rounded-2xl border p-6 shadow-2xl animate-[elgeniusFadeUp_0.2s_ease-out]"
            style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">
                {editingId ? 'تعديل سجل دخل' : 'إضافة دخل جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  الوصف
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    المبلغ (ج.م)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-lg border text-sm tabular-nums"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    التاريخ
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-lg border text-sm font-mono-num"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  طريقة الدفع
                </label>
                <select
                  value={paymentMethod}
                  onChange={(e) => setPaymentMethod(e.target.value as PaymentMethod)}
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                >
                  {PAYMENT_METHODS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-sm font-semibold border hover:bg-white/5 cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg text-sm font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 cursor-pointer"
                >
                  حفظ الدخل
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== EXPENSES VIEW ==================== */
interface ExpensesViewProps extends BrandProps {
  records: ExpenseRecord[];
  watermark: boolean;
  onSave: (records: ExpenseRecord[]) => void;
  onRequestConfirm: (title: string, message: string, onConfirm: () => void) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function ExpensesView({
  records,
  watermark,
  appName,
  appSubtitle,
  customLogo,
  onSave,
  onRequestConfirm,
  onNotify,
}: ExpensesViewProps) {
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('الكل');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [description, setDescription] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [category, setCategory] = useState<ExpenseCategory>('شراء بضاعة وألعاب');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortByDateDesc(records).filter((r) => {
      if (catFilter !== 'الكل' && r.category !== catFilter) return false;
      if (!q) return true;
      return (
        r.description.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q)
      );
    });
  }, [records, search, catFilter]);

  const totalExpenses = useMemo(
    () => filtered.reduce((s, r) => s + (Number(r.amount) || 0), 0),
    [filtered]
  );

  const openAdd = () => {
    setEditingId(null);
    setDescription('');
    setAmount('');
    setDate(todayISO());
    setCategory('شراء بضاعة وألعاب');
    setModalOpen(true);
  };

  const openEdit = (r: ExpenseRecord) => {
    setEditingId(r.id);
    setDescription(r.description);
    setAmount(String(r.amount));
    setDate(r.date || todayISO());
    setCategory(r.category);
    setModalOpen(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!description.trim() || !num || num <= 0) {
      onNotify('error', 'يرجى إدخال الوصف ومبلغ صحيح');
      return;
    }

    if (editingId) {
      onSave(
        records.map((r) =>
          r.id === editingId
            ? {
                ...r,
                description: description.trim(),
                amount: num,
                date,
                category,
              }
            : r
        )
      );
      onNotify('success', 'تم تعديل المصروف بنجاح');
    } else {
      onSave([
        {
          id: uid('exp'),
          description: description.trim(),
          amount: num,
          date,
          category,
          createdAt: Date.now(),
        },
        ...records,
      ]);
      onNotify('success', 'تم تسجيل المصروف بنجاح');
    }
    setModalOpen(false);
  };

  const handleDelete = (r: ExpenseRecord) => {
    onRequestConfirm(
      'حذف مصروف',
      `هل أنت متأكد من حذف المصروف "${r.description}" بقيمة ${formatMoney(r.amount)}؟`,
      () => {
        onSave(records.filter((item) => item.id !== r.id));
        onNotify('success', 'تم حذف المصروف');
      }
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold">سجل المصروفات والتشغيل</h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            عدد العمليات: {filtered.length} · مجموع المصروفات:{' '}
            <span className="tabular-nums font-bold text-rose-400">
              {formatMoney(totalExpenses)}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <PrintExportMenu
            onNotify={onNotify}
            getPayload={() => ({
              title: 'تقرير سجل المصروفات والتشغيل',
              filenameBase: 'factory_expenses',
              watermark,
              appName,
              appSubtitle,
              customLogo,
              columns: [
                { key: 'description', label: 'الوصف' },
                { key: 'category', label: 'البند' },
                { key: 'amount', label: 'المبلغ' },
                { key: 'date', label: 'التاريخ' },
              ],
              rows: filtered.map((r) => ({
                description: r.description,
                category: r.category,
                amount: formatMoney(r.amount),
                date: r.date,
              })),
              totalsLabel: 'مجموع المصروفات',
              totalsValue: formatMoney(totalExpenses),
            })}
          />
          <button
            type="button"
            onClick={openAdd}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold text-white bg-rose-600 hover:bg-rose-500 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة مصروف</span>
          </button>
        </div>
      </div>

      <div
        className="theme-card rounded-xl border p-3.5 flex flex-col sm:flex-row gap-3"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث في المصروفات..."
            className="w-full pr-9 pl-3 py-2 rounded-lg border text-sm"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
          />
        </div>
        <select
          value={catFilter}
          onChange={(e) => setCatFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border text-sm"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
        >
          <option value="الكل">كل البنود</option>
          {EXPENSE_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div
        className="theme-card rounded-xl border overflow-hidden"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr
                className="border-b text-right"
                style={{
                  backgroundColor: 'var(--bg-panel-alt)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                <th className="py-3 px-3 font-semibold">الوصف</th>
                <th className="py-3 px-3 font-semibold">البند</th>
                <th className="py-3 px-3 font-semibold">المبلغ</th>
                <th className="py-3 px-3 font-semibold">التاريخ</th>
                <th className="py-3 px-3 font-semibold text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                    لا توجد مصروفات مطابقة.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr
                    key={r.id}
                    className="border-b last:border-b-0 hover:bg-white/5"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <td className="py-3 px-3 font-semibold">{r.description}</td>
                    <td className="py-3 px-3">{r.category}</td>
                    <td className="py-3 px-3 tabular-nums font-bold text-rose-400">
                      {formatMoney(r.amount)}
                    </td>
                    <td className="py-3 px-3 font-mono-num" style={{ color: 'var(--text-muted)' }}>
                      {r.date}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(r)}
                          className="p-1.5 rounded-lg hover:bg-white/10 text-cyan-400 cursor-pointer"
                          title="تعديل"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(r)}
                          className="p-1.5 rounded-lg hover:bg-white/10 text-rose-400 cursor-pointer"
                          title="حذف"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div
            className="w-full max-w-md rounded-2xl border p-6 shadow-2xl animate-[elgeniusFadeUp_0.2s_ease-out]"
            style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">
                {editingId ? 'تعديل مصروف' : 'إضافة مصروف جديد'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  الوصف
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    المبلغ (ج.م)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-lg border text-sm tabular-nums"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    التاريخ
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-lg border text-sm font-mono-num"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  البند
                </label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-sm font-semibold border hover:bg-white/5 cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg text-sm font-bold text-white bg-rose-600 hover:bg-rose-500 cursor-pointer"
                >
                  حفظ المصروف
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}

/* ==================== ADVANCES VIEW ==================== */
interface AdvancesViewProps extends BrandProps {
  records: AdvanceRecord[];
  watermark: boolean;
  onSave: (records: AdvanceRecord[]) => void;
  onRequestConfirm: (title: string, message: string, onConfirm: () => void) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function AdvancesView({
  records,
  watermark,
  appName,
  appSubtitle,
  customLogo,
  onSave,
  onRequestConfirm,
  onNotify,
}: AdvancesViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('الكل');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [personName, setPersonName] = useState('');
  const [amount, setAmount] = useState('');
  const [date, setDate] = useState(todayISO());
  const [status, setStatus] = useState<AdvanceStatus>('معلقة');
  const [notes, setNotes] = useState('');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortByDateDesc(records).filter((r) => {
      if (statusFilter !== 'الكل' && r.status !== statusFilter) return false;
      if (!q) return true;
      return (
        r.personName.toLowerCase().includes(q) ||
        r.notes.toLowerCase().includes(q)
      );
    });
  }, [records, search, statusFilter]);

  const pendingTotal = useMemo(
    () =>
      filtered
        .filter((r) => r.status === 'معلقة')
        .reduce((s, r) => s + (Number(r.amount) || 0), 0),
    [filtered]
  );

  const openAdd = () => {
    setEditingId(null);
    setPersonName('');
    setAmount('');
    setDate(todayISO());
    setStatus('معلقة');
    setNotes('');
    setModalOpen(true);
  };

  const openEdit = (r: AdvanceRecord) => {
    setEditingId(r.id);
    setPersonName(r.personName);
    setAmount(String(r.amount));
    setDate(r.date || todayISO());
    setStatus(r.status);
    setNotes(r.notes);
    setModalOpen(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const num = Number(amount);
    if (!personName.trim() || !num || num <= 0) {
      onNotify('error', 'يرجى إدخال اسم العامل / الأسطى ومبلغ صحيح');
      return;
    }

    if (editingId) {
      onSave(
        records.map((r) =>
          r.id === editingId
            ? {
                ...r,
                personName: personName.trim(),
                amount: num,
                date,
                status,
                notes: notes.trim(),
              }
            : r
        )
      );
      onNotify('success', 'تم تحديث السلفة بنجاح');
    } else {
      onSave([
        {
          id: uid('adv'),
          personName: personName.trim(),
          amount: num,
          date,
          status,
          notes: notes.trim(),
          createdAt: Date.now(),
        },
        ...records,
      ]);
      onNotify('success', 'تم تسجيل السلفة بنجاح');
    }
    setModalOpen(false);
  };

  const handleDelete = (r: AdvanceRecord) => {
    onRequestConfirm(
      'حذف سجل سلفة',
      `هل أنت متأكد من حذف سلفة "${r.personName}" بقيمة ${formatMoney(r.amount)}؟`,
      () => {
        onSave(records.filter((item) => item.id !== r.id));
        onNotify('success', 'تم حذف السجل');
      }
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold">سلف العمال والصنايعية</h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            عدد السجلات: {filtered.length} · مجموع السلف المعلقة فقط:{' '}
            <span className="tabular-nums font-bold text-amber-400">
              {formatMoney(pendingTotal)}
            </span>
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5">
          <PrintExportMenu
            onNotify={onNotify}
            getPayload={() => ({
              title: 'تقرير سجل السلف',
              filenameBase: 'factory_advances',
              watermark,
              appName,
              appSubtitle,
              customLogo,
              columns: [
                { key: 'personName', label: 'اسم الصنايعي / العامل' },
                { key: 'amount', label: 'المبلغ' },
                { key: 'status', label: 'الحالة' },
                { key: 'date', label: 'التاريخ' },
                { key: 'notes', label: 'ملاحظات' },
              ],
              rows: filtered.map((r) => ({
                personName: r.personName,
                amount: formatMoney(r.amount),
                status: r.status,
                date: r.date,
                notes: r.notes,
              })),
              totalsLabel: 'مجموع السلف المعلقة فقط',
              totalsValue: formatMoney(pendingTotal),
            })}
          />
          <button
            type="button"
            onClick={openAdd}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة سلفة</span>
          </button>
        </div>
      </div>

      <div
        className="theme-card rounded-xl border p-3.5 flex flex-col sm:flex-row gap-3"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث باسم الصنايعي أو الملاحظات..."
            className="w-full pr-9 pl-3 py-2 rounded-lg border text-sm"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border text-sm"
          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
        >
          <option value="الكل">كل الحالات</option>
          {ADVANCE_STATUSES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      <div
        className="theme-card rounded-xl border overflow-hidden"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm">
            <thead>
              <tr
                className="border-b text-right"
                style={{
                  backgroundColor: 'var(--bg-panel-alt)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                <th className="py-3 px-3 font-semibold">اسم العامل / الأسطى</th>
                <th className="py-3 px-3 font-semibold">المبلغ</th>
                <th className="py-3 px-3 font-semibold">الحالة</th>
                <th className="py-3 px-3 font-semibold">التاريخ</th>
                <th className="py-3 px-3 font-semibold">ملاحظات</th>
                <th className="py-3 px-3 font-semibold text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                    لا توجد سلف مطابقة.
                  </td>
                </tr>
              ) : (
                filtered.map((r) => (
                  <tr
                    key={r.id}
                    className="border-b last:border-b-0 hover:bg-white/5"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <td className="py-3 px-3 font-bold">{r.personName}</td>
                    <td className="py-3 px-3 tabular-nums font-bold text-amber-400">
                      {formatMoney(r.amount)}
                    </td>
                    <td className="py-3 px-3 font-semibold">
                      <span
                        className={
                          r.status === 'مسددة' ? 'text-emerald-400' : 'text-amber-400'
                        }
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono-num" style={{ color: 'var(--text-muted)' }}>
                      {r.date}
                    </td>
                    <td className="py-3 px-3" style={{ color: 'var(--text-muted)' }}>
                      {r.notes || '—'}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openEdit(r)}
                          className="p-1.5 rounded-lg hover:bg-white/10 text-cyan-400 cursor-pointer"
                          title="تعديل"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(r)}
                          className="p-1.5 rounded-lg hover:bg-white/10 text-rose-400 cursor-pointer"
                          title="حذف"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div
            className="w-full max-w-md rounded-2xl border p-6 shadow-2xl animate-[elgeniusFadeUp_0.2s_ease-out]"
            style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">
                {editingId ? 'تعديل سلفة' : 'إضافة سلفة جديدة'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  اسم العامل / الأسطى
                </label>
                <input
                  type="text"
                  value={personName}
                  onChange={(e) => setPersonName(e.target.value)}
                  required
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                />
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    المبلغ
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="any"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-lg border text-sm tabular-nums"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    التاريخ
                  </label>
                  <input
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-lg border text-sm font-mono-num"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    الحالة
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as AdvanceStatus)}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  >
                    {ADVANCE_STATUSES.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  ملاحظات
                </label>
                <textarea
                  rows={2}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                />
              </div>
              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 rounded-lg text-sm font-semibold border hover:bg-white/5 cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  className="px-5 py-2 rounded-lg text-sm font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 cursor-pointer"
                >
                  حفظ السلفة
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
