import { useMemo, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Minus,
  Palette,
  Pencil,
  Plus,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type {
  MaterialUnit,
  Part,
  PartCategory,
  ProductColorVariant,
} from '../types/elgenius';
import {
  formatMoney,
  getProductTotalStock,
  sortByDateDesc,
  todayISO,
  uid,
} from '../utils/storage';
import { PrintExportMenu } from './PrintExportMenu';

interface PartsViewProps {
  parts: Part[];
  appName: string;
  appSubtitle: string;
  customLogo: string;
  watermark: boolean;
  onSave: (parts: Part[]) => void;
  onRequestConfirm: (title: string, message: string, onConfirm: () => void) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const PRODUCT_CATEGORIES: PartCategory[] = [
  'ألعاب سحرية',
  'خدع كوتشينة',
  'مقالب',
  'خفة يد',
  'أدوات مسرح',
  'إكسسوارات',
  'أخرى',
];

const UNIT_OPTIONS: MaterialUnit[] = [
  'قطعة',
  'علبة',
  'كوتشينة',
  'طقم',
  'مجموعة',
  'دستة',
];

const PRESET_COLORS: { name: string; hex: string }[] = [
  { name: 'أحمر', hex: '#ef4444' },
  { name: 'أزرق', hex: '#3b82f6' },
  { name: 'أسود', hex: '#1e293b' },
  { name: 'أبيض', hex: '#f8fafc' },
  { name: 'ذهبي', hex: '#f59e0b' },
  { name: 'فضي', hex: '#cbd5e1' },
  { name: 'أخضر', hex: '#10b981' },
  { name: 'أصفر', hex: '#eab308' },
  { name: 'بنفسجي', hex: '#8b5cf6' },
  { name: 'برتقالي', hex: '#f97316' },
];

export function PartsView({
  parts,
  appName,
  appSubtitle,
  customLogo,
  watermark,
  onSave,
  onRequestConfirm,
  onNotify,
}: PartsViewProps) {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState('الكل');
  const [onlyLow, setOnlyLow] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [type, setType] = useState<PartCategory>('ألعاب سحرية');
  const [unit, setUnit] = useState<MaterialUnit>('قطعة');
  const [colorOrSpec, setColorOrSpec] = useState('');
  const [quantity, setQuantity] = useState('1');
  const [alertThreshold, setAlertThreshold] = useState('5');
  const [buyPrice, setBuyPrice] = useState('0');
  const [sellPrice, setSellPrice] = useState('0');

  const [hasColors, setHasColors] = useState(false);
  const [colorVariants, setColorVariants] = useState<ProductColorVariant[]>([]);
  const [newColorName, setNewColorName] = useState('');
  const [newColorHex, setNewColorHex] = useState('#ef4444');
  const [newColorQty, setNewColorQty] = useState('1');

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortByDateDesc(parts).filter((p) => {
      const total = getProductTotalStock(p);
      if (typeFilter !== 'الكل' && p.type !== typeFilter) return false;
      if (onlyLow && total > p.alertThreshold) return false;
      if (!q) return true;
      const colorText = (p.colorVariants || []).map((v) => v.colorName).join(' ');
      return (
        p.name.toLowerCase().includes(q) ||
        p.type.toLowerCase().includes(q) ||
        (p.colorOrSpec || '').toLowerCase().includes(q) ||
        colorText.toLowerCase().includes(q)
      );
    });
  }, [parts, search, typeFilter, onlyLow]);

  const inventoryStats = useMemo(() => {
    let totalPieces = 0;
    let totalValue = 0;
    let lowCount = 0;
    for (const p of filtered) {
      const qty = getProductTotalStock(p);
      totalPieces += qty;
      totalValue += (Number(p.sellPrice) || 0) * qty;
      if (qty <= p.alertThreshold) lowCount++;
    }
    return { totalPieces, totalValue, lowCount };
  }, [filtered]);

  const adjustQty = (partId: string, delta: number) => {
    onSave(
      parts.map((p) =>
        p.id === partId
          ? { ...p, quantity: Math.max(0, (Number(p.quantity) || 0) + delta) }
          : p
      )
    );
  };

  const adjustVariantQty = (partId: string, variantId: string, delta: number) => {
    onSave(
      parts.map((p) => {
        if (p.id !== partId || !p.colorVariants) return p;
        const nextVariants = p.colorVariants.map((v) =>
          v.id === variantId
            ? { ...v, quantity: Math.max(0, (Number(v.quantity) || 0) + delta) }
            : v
        );
        const total = nextVariants.reduce((s, v) => s + Math.max(0, Number(v.quantity) || 0), 0);
        return { ...p, colorVariants: nextVariants, quantity: total };
      })
    );
  };

  const openAdd = () => {
    setEditingId(null);
    setName('');
    setType('ألعاب سحرية');
    setUnit('قطعة');
    setColorOrSpec('');
    setQuantity('1');
    setAlertThreshold('5');
    setBuyPrice('0');
    setSellPrice('0');
    setHasColors(false);
    setColorVariants([]);
    setNewColorName('');
    setNewColorHex('#ef4444');
    setNewColorQty('5');
    setModalOpen(true);
  };

  const openEdit = (p: Part) => {
    setEditingId(p.id);
    setName(p.name);
    setType(p.type);
    setUnit(p.unit || 'قطعة');
    setColorOrSpec(p.colorOrSpec || '');
    setQuantity(String(getProductTotalStock(p)));
    setAlertThreshold(String(p.alertThreshold));
    setBuyPrice(String(p.buyPrice));
    setSellPrice(String(p.sellPrice));
    setHasColors(Boolean(p.hasColors && p.colorVariants && p.colorVariants.length > 0));
    setColorVariants((p.colorVariants || []).map((v) => ({ ...v })));
    setNewColorName('');
    setNewColorHex('#ef4444');
    setNewColorQty('1');
    setModalOpen(true);
  };

  const handleAddColorVariant = () => {
    const cleanName = newColorName.trim();
    if (!cleanName) {
      onNotify('error', 'اكتب اسم اللون أولاً (مثل: أحمر، أسود، ذهبي)');
      return;
    }
    const qty = Math.max(0, Math.floor(Number(newColorQty) || 0));
    const existingIdx = colorVariants.findIndex(
      (v) => v.colorName.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (existingIdx >= 0) {
      setColorVariants((prev) =>
        prev.map((v, i) =>
          i === existingIdx ? { ...v, colorHex: newColorHex, quantity: v.quantity + qty } : v
        )
      );
    } else {
      setColorVariants((prev) => [
        ...prev,
        { id: uid('col'), colorName: cleanName, colorHex: newColorHex, quantity: qty },
      ]);
    }
    setNewColorName('');
    setNewColorQty('1');
  };

  const handleRemoveColorVariant = (id: string) => {
    setColorVariants((prev) => prev.filter((v) => v.id !== id));
  };

  const computedModalColorTotal = colorVariants.reduce(
    (s, v) => s + Math.max(0, Number(v.quantity) || 0),
    0
  );

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      onNotify('error', 'يرجى إدخال اسم المنتج');
      return;
    }

    if (hasColors && colorVariants.length === 0) {
      onNotify('error', 'أضف لوناً واحداً على الأقل أو ألغِ خيار القطع الملونة');
      return;
    }

    const finalQty = hasColors
      ? computedModalColorTotal
      : Math.max(0, Number(quantity) || 0);
    const thresh = Math.max(0, Number(alertThreshold) || 0);
    const buy = Math.max(0, Number(buyPrice) || 0);
    const sell = Math.max(0, Number(sellPrice) || 0);

    const payloadColors = hasColors ? colorVariants : [];

    if (editingId) {
      onSave(
        parts.map((p) =>
          p.id === editingId
            ? {
                ...p,
                name: name.trim(),
                type,
                unit,
                colorOrSpec: colorOrSpec.trim(),
                hasColors,
                colorVariants: payloadColors,
                quantity: finalQty,
                alertThreshold: thresh,
                buyPrice: buy,
                sellPrice: sell,
              }
            : p
        )
      );
      onNotify('success', 'تم تحديث المنتج والألوان بنجاح');
    } else {
      const next: Part = {
        id: uid('prod'),
        name: name.trim(),
        type,
        unit,
        colorOrSpec: colorOrSpec.trim(),
        hasColors,
        colorVariants: payloadColors,
        quantity: finalQty,
        alertThreshold: thresh,
        buyPrice: buy,
        sellPrice: sell,
        date: todayISO(),
        createdAt: Date.now(),
      };
      onSave([next, ...parts]);
      onNotify('success', 'تمت إضافة المنتج إلى مخزون المحل بنجاح');
    }
    setModalOpen(false);
  };

  const handleDelete = (p: Part) => {
    onRequestConfirm(
      'حذف منتج من المحل',
      `هل أنت متأكد من حذف "${p.name}" من مخزون المحل؟`,
      () => {
        onSave(parts.filter((item) => item.id !== p.id));
        onNotify('success', 'تم حذف المنتج');
      }
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold">منتجات المحل والمخزون بالألوان</h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            الأصناف: <strong className="tabular-nums">{filtered.length}</strong> · إجمالي القطع:{' '}
            <strong className="tabular-nums">{inventoryStats.totalPieces}</strong> · قيمة المخزون بسعر البيع:{' '}
            <span className="tabular-nums font-semibold text-emerald-400">
              {formatMoney(inventoryStats.totalValue)}
            </span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PrintExportMenu
            onNotify={onNotify}
            getPayload={() => ({
              title: 'تقرير منتجات محل مصطفى ماجك والألوان',
              filenameBase: 'mostafa_magic_products',
              watermark,
              appName,
              appSubtitle,
              customLogo,
              columns: [
                { key: 'name', label: 'المنتج' },
                { key: 'type', label: 'التصنيف' },
                { key: 'colors', label: 'تفاصيل الألوان' },
                { key: 'quantity', label: 'الإجمالي المتاح' },
                { key: 'buyPrice', label: 'التكلفة' },
                { key: 'sellPrice', label: 'سعر الوحدة' },
                { key: 'totalValue', label: 'قيمة الكمية' },
              ],
              rows: filtered.map((p) => {
                const total = getProductTotalStock(p);
                const colorsText =
                  p.hasColors && p.colorVariants?.length
                    ? p.colorVariants.map((v) => `${v.colorName}: ${v.quantity}`).join(' | ')
                    : 'لون واحد / غير محدد';
                return {
                  name: p.name,
                  type: p.type,
                  colors: colorsText,
                  quantity: `${total} ${p.unit || ''}`,
                  buyPrice: formatMoney(p.buyPrice),
                  sellPrice: formatMoney(p.sellPrice),
                  totalValue: formatMoney(p.sellPrice * total),
                };
              }),
              totalsLabel: 'إجمالي قيمة المخزون بسعر البيع',
              totalsValue: formatMoney(inventoryStats.totalValue),
            })}
          />
          <button
            type="button"
            onClick={openAdd}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold text-slate-950 whitespace-nowrap shrink-0 cursor-pointer hover:brightness-110"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <Plus className="w-4 h-4" />
            <span>إضافة منتج جديد</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div
        className="theme-card rounded-xl border p-3.5 flex flex-col md:flex-row items-stretch md:items-center gap-3"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="ابحث باسم اللعبة أو الخدعة أو اللون (مثلاً: كوتشينة، أحمر، مقلب)..."
            className="w-full pr-9 pl-3 py-2 rounded-lg border text-sm focus:outline-none"
            style={{
              backgroundColor: 'var(--bg-input)',
              borderColor: 'var(--border-subtle)',
            }}
          />
        </div>

        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border text-sm"
          style={{
            backgroundColor: 'var(--bg-input)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <option value="الكل">كل التصنيفات</option>
          {PRODUCT_CATEGORIES.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <button
          type="button"
          onClick={() => setOnlyLow((v) => !v)}
          className={`px-3.5 py-2 rounded-lg border text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
            onlyLow
              ? 'bg-amber-500/20 border-amber-500 text-amber-300'
              : 'hover:bg-white/5'
          }`}
          style={!onlyLow ? { borderColor: 'var(--border-subtle)' } : undefined}
        >
          النواقص فقط ({inventoryStats.lowCount})
        </button>
      </div>

      {/* Table */}
      <div
        className="theme-card rounded-xl border overflow-hidden"
        style={{
          backgroundColor: 'var(--bg-panel)',
          borderColor: 'var(--border-subtle)',
        }}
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
                <th className="py-3 px-3 font-semibold">اسم المنتج</th>
                <th className="py-3 px-3 font-semibold">التصنيف</th>
                <th className="py-3 px-3 font-semibold">القطع الملونة / الكمية</th>
                <th className="py-3 px-3 font-semibold">إجمالي المتاح</th>
                <th className="py-3 px-3 font-semibold">سعر الوحدة</th>
                <th className="py-3 px-3 font-semibold">التكلفة</th>
                <th className="py-3 px-3 font-semibold">الحالة</th>
                <th className="py-3 px-3 font-semibold text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={8}
                    className="py-10 text-center text-sm"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    لا توجد منتجات مطابقة لبحثك. أضف منتجاتك لتظهر تلقائياً عند إنشاء التذاكر.
                  </td>
                </tr>
              ) : (
                filtered.map((p) => {
                  const totalQty = getProductTotalStock(p);
                  const isLow = totalQty <= p.alertThreshold;
                  const hasVariantRows = Boolean(p.hasColors && p.colorVariants && p.colorVariants.length > 0);
                  return (
                    <tr
                      key={p.id}
                      className={`border-b last:border-b-0 transition-colors ${
                        isLow ? 'bg-amber-500/5 hover:bg-amber-500/10' : 'hover:bg-white/5'
                      }`}
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <td className="py-3 px-3">
                        <div className="font-bold">{p.name}</div>
                        {p.colorOrSpec && (
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {p.colorOrSpec}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
                        {p.type}
                      </td>
                      <td className="py-3 px-3">
                        {hasVariantRows ? (
                          <div className="flex flex-wrap gap-1.5">
                            {p.colorVariants!.map((v) => (
                              <div
                                key={v.id}
                                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md border text-[11px]"
                                style={{
                                  borderColor: 'var(--border-subtle)',
                                  backgroundColor: 'var(--bg-input)',
                                }}
                              >
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-white/30 shrink-0"
                                  style={{ backgroundColor: v.colorHex }}
                                />
                                <span>{v.colorName}:</span>
                                <button
                                  type="button"
                                  onClick={() => adjustVariantQty(p.id, v.id, -1)}
                                  className="hover:text-rose-400 cursor-pointer px-0.5"
                                  title="إنقاص 1"
                                >
                                  -
                                </button>
                                <strong
                                  className={`tabular-nums ${
                                    v.quantity === 0 ? 'text-rose-400' : ''
                                  }`}
                                >
                                  {v.quantity}
                                </strong>
                                <button
                                  type="button"
                                  onClick={() => adjustVariantQty(p.id, v.id, 1)}
                                  className="hover:text-emerald-400 cursor-pointer px-0.5"
                                  title="زيادة 1"
                                >
                                  +
                                </button>
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => adjustQty(p.id, -1)}
                              className="w-6 h-6 rounded border flex items-center justify-center hover:bg-white/10 cursor-pointer"
                              style={{ borderColor: 'var(--border-subtle)' }}
                              title="إنقاص 1"
                            >
                              <Minus className="w-3 h-3" />
                            </button>
                            <span className="min-w-[44px] text-center tabular-nums font-bold">
                              {totalQty}
                            </span>
                            <button
                              type="button"
                              onClick={() => adjustQty(p.id, 1)}
                              className="w-6 h-6 rounded border flex items-center justify-center hover:bg-white/10 cursor-pointer"
                              style={{ borderColor: 'var(--border-subtle)' }}
                              title="زيادة 1"
                            >
                              <Plus className="w-3 h-3" />
                            </button>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 tabular-nums font-bold whitespace-nowrap">
                        <span className={isLow ? 'text-amber-400' : ''}>
                          {totalQty} {p.unit || 'قطعة'}
                        </span>
                      </td>
                      <td className="py-3 px-3 tabular-nums font-bold text-emerald-400 whitespace-nowrap">
                        {formatMoney(p.sellPrice)}
                      </td>
                      <td className="py-3 px-3 tabular-nums whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
                        {formatMoney(p.buyPrice)}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {totalQty === 0 ? (
                          <span className="text-rose-400 font-bold">نفد</span>
                        ) : isLow ? (
                          <span className="inline-flex items-center gap-1 text-amber-400 font-bold">
                            <AlertTriangle className="w-3.5 h-3.5" />
                            <span>ناقص</span>
                          </span>
                        ) : (
                          <span className="text-emerald-400 font-semibold">متوفر</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(p)}
                            className="p-1.5 rounded-lg hover:bg-white/10 text-cyan-400 cursor-pointer"
                            title="تعديل المنتج والألوان"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(p)}
                            className="p-1.5 rounded-lg hover:bg-white/10 text-rose-400 cursor-pointer"
                            title="حذف"
                          >
                            <Trash2 className="w-4 h-4" />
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
      </div>

      {/* Add / Edit Product Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
          <div
            className="w-full max-w-2xl rounded-2xl border p-6 shadow-2xl animate-[elgeniusFadeUp_0.2s_ease-out] my-6"
            style={{
              backgroundColor: 'var(--bg-panel)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">
                {editingId ? 'تعديل منتج وألوانه' : 'إضافة منتج جديد لمحل مصطفى ماجك'}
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
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    اسم المنتج / اللعبة *
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="مثال: كوتشينة سحرية بايسيكل"
                    required
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    التصنيف
                  </label>
                  <select
                    value={type}
                    onChange={(e) => setType(e.target.value as PartCategory)}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  >
                    {PRODUCT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    الوحدة
                  </label>
                  <select
                    value={unit}
                    onChange={(e) => setUnit(e.target.value as MaterialUnit)}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  >
                    {UNIT_OPTIONS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    وصف / مواصفات إضافية (اختياري)
                  </label>
                  <input
                    type="text"
                    value={colorOrSpec}
                    onChange={(e) => setColorOrSpec(e.target.value)}
                    placeholder="مثال: حجم كبير، بطارية مرفقة، شرح فيديو"
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1 text-emerald-400">
                    سعر الوحدة (للبيع) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={sellPrice}
                    onChange={(e) => setSellPrice(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-lg border text-sm font-bold tabular-nums"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    سعر التكلفة (شراء)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={buyPrice}
                    onChange={(e) => setBuyPrice(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border text-sm tabular-nums"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    {hasColors ? 'الإجمالي (من الألوان)' : 'الكمية المتاحة'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    value={hasColors ? String(computedModalColorTotal) : quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    disabled={hasColors}
                    required
                    className="w-full px-3 py-2 rounded-lg border text-sm tabular-nums disabled:opacity-70"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    حد التنبيه للنقص
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={alertThreshold}
                    onChange={(e) => setAlertThreshold(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-lg border text-sm tabular-nums"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              </div>

              {/* Colored Variants Section */}
              <div
                className="rounded-xl border p-4 space-y-3"
                style={{
                  backgroundColor: 'var(--bg-panel-alt)',
                  borderColor: hasColors ? 'var(--primary)' : 'var(--border-subtle)',
                }}
              >
                <label className="flex items-center justify-between gap-3 cursor-pointer">
                  <div className="flex items-center gap-2">
                    <Palette className="w-4 h-4" style={{ color: 'var(--primary)' }} />
                    <div>
                      <div className="text-sm font-bold">هل المنتج له قطع ملونة (ألوان مختلفة)؟</div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        حدد كل لون وعدد القطع الموجودة منه ليظهر تلقائياً عند عمل تذكرة للعميل
                      </div>
                    </div>
                  </div>
                  <input
                    type="checkbox"
                    checked={hasColors}
                    onChange={(e) => setHasColors(e.target.checked)}
                    className="w-5 h-5 accent-amber-400 cursor-pointer"
                  />
                </label>

                {hasColors && (
                  <div className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                    {/* Quick color presets */}
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] ml-1" style={{ color: 'var(--text-muted)' }}>
                        ألوان سريعة:
                      </span>
                      {PRESET_COLORS.map((c) => (
                        <button
                          key={c.name}
                          type="button"
                          onClick={() => {
                            setNewColorName(c.name);
                            setNewColorHex(c.hex);
                          }}
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[11px] hover:bg-white/10 cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full border border-white/30"
                            style={{ backgroundColor: c.hex }}
                          />
                          <span>{c.name}</span>
                        </button>
                      ))}
                    </div>

                    {/* Add color row */}
                    <div className="grid grid-cols-12 gap-2 items-end">
                      <div className="col-span-5 sm:col-span-5">
                        <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                          اسم اللون
                        </label>
                        <input
                          type="text"
                          value={newColorName}
                          onChange={(e) => setNewColorName(e.target.value)}
                          placeholder="أحمر / ذهبي / أسود..."
                          className="w-full px-2.5 py-2 rounded-lg border text-xs"
                          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                          الدرجة
                        </label>
                        <input
                          type="color"
                          value={newColorHex}
                          onChange={(e) => setNewColorHex(e.target.value)}
                          className="w-full h-[34px] rounded-lg border cursor-pointer bg-transparent"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        />
                      </div>
                      <div className="col-span-2">
                        <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                          العدد
                        </label>
                        <input
                          type="number"
                          min="0"
                          value={newColorQty}
                          onChange={(e) => setNewColorQty(e.target.value)}
                          className="w-full px-2 py-2 rounded-lg border text-xs tabular-nums"
                          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                        />
                      </div>
                      <div className="col-span-3">
                        <button
                          type="button"
                          onClick={handleAddColorVariant}
                          className="w-full py-2 px-2 rounded-lg text-xs font-bold text-slate-950 cursor-pointer hover:brightness-110"
                          style={{ backgroundColor: 'var(--primary)' }}
                        >
                          + إضافة لون
                        </button>
                      </div>
                    </div>

                    {/* Existing added colors */}
                    {colorVariants.length > 0 && (
                      <div className="space-y-1.5">
                        {colorVariants.map((v) => (
                          <div
                            key={v.id}
                            className="flex items-center justify-between gap-2 px-3 py-1.5 rounded-lg border"
                            style={{
                              backgroundColor: 'var(--bg-input)',
                              borderColor: 'var(--border-subtle)',
                            }}
                          >
                            <div className="flex items-center gap-2 text-xs font-semibold">
                              <span
                                className="w-4 h-4 rounded-full border border-white/30"
                                style={{ backgroundColor: v.colorHex }}
                              />
                              <span>{v.colorName}</span>
                            </div>
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                min="0"
                                value={v.quantity}
                                onChange={(e) =>
                                  setColorVariants((prev) =>
                                    prev.map((item) =>
                                      item.id === v.id
                                        ? { ...item, quantity: Math.max(0, Number(e.target.value) || 0) }
                                        : item
                                    )
                                  )
                                }
                                className="w-16 px-2 py-1 rounded border text-xs text-center tabular-nums"
                                style={{
                                  backgroundColor: 'var(--bg-panel)',
                                  borderColor: 'var(--border-subtle)',
                                }}
                              />
                              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                {unit}
                              </span>
                              <button
                                type="button"
                                onClick={() => handleRemoveColorVariant(v.id)}
                                className="p-1 text-rose-400 hover:bg-rose-500/15 rounded cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                        <div className="text-xs font-bold text-left pt-1" style={{ color: 'var(--primary)' }}>
                          إجمالي القطع من جميع الألوان: {computedModalColorTotal} {unit}
                        </div>
                      </div>
                    )}
                  </div>
                )}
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
                  className="px-5 py-2 rounded-lg text-sm font-bold text-slate-950 cursor-pointer hover:brightness-110"
                  style={{ backgroundColor: 'var(--primary)' }}
                >
                  حفظ المنتج
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
