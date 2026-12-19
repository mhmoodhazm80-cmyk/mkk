import { useMemo, useState, type FormEvent } from 'react';
import {
  Ban,
  Banknote,
  CheckCircle,
  MessageCircle,
  Package,
  Pencil,
  Phone,
  Plus,
  Printer,
  Search,
  ShoppingBag,
  Trash2,
  Truck,
  X,
} from 'lucide-react';
import type {
  ClientCategory,
  OrderStage,
  Part,
  Ticket,
  TicketOrderItem,
  TicketPaymentMethod,
} from '../types/elgenius';
import {
  applyOrderItemsStockDelta,
  formatMoney,
  getProductTotalStock,
  sortByDateDesc,
  summarizeOrderItems,
  todayISO,
  uid,
} from '../utils/storage';
import { printTicketReceipt } from '../utils/printExport';
import { PrintExportMenu } from './PrintExportMenu';

interface TicketsViewProps {
  tickets: Ticket[];
  parts: Part[];
  appName: string;
  appSubtitle: string;
  customLogo: string;
  shopPhone?: string;
  shopAddress?: string;
  watermark: boolean;
  onSaveWithStock: (tickets: Ticket[], nextParts: Part[]) => void;
  onReceiveDeposit: (ticket: Ticket) => void;
  onReceiveTicket: (ticket: Ticket) => void;
  onRejectTicket: (
    ticketId: string,
    reason: string,
    returnedToCustomer: boolean,
    restoreStock: boolean
  ) => void;
  onOpenWhatsAppChat?: (name: string, phone: string, orderNumber?: string) => void;
  onRequestConfirm: (title: string, message: string, onConfirm: () => void) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const STAGE_OPTIONS: OrderStage[] = ['لسه بيجهز', 'لسه بيتسلم', 'تم التسليم'];

const PAYMENT_OPTIONS: TicketPaymentMethod[] = [
  'انستاباي',
  'فودافون كاش',
  'نقدي',
  'تحويل بنكي',
  'لم يدفع بعد',
];

const CLIENT_CATEGORIES: ClientCategory[] = [
  'أونلاين / شحن',
  'من المحل مباشرة',
  'عميل جملة',
  'صانع محتوى / عروض',
];

const REJECT_REASONS = [
  'رفض استلام الشحنة من شركة الشحن',
  'إلغاء العميل قبل التسليم',
  'رقم العميل غير متاح / لم يرد',
  'طلب استبدال بلعبة أو لون آخر',
  'تأخير من شركة الشحن',
];

function generateNextOrderNumber(tickets: Ticket[]): string {
  let max = 1000;
  for (const t of tickets) {
    const match = t.ticketNumber.match(/\d+/);
    if (match) {
      const n = parseInt(match[0], 10);
      if (n > max) max = n;
    }
  }
  return `MM-${max + 1}`;
}

export function TicketsView({
  tickets,
  parts,
  appName,
  appSubtitle,
  customLogo,
  shopPhone,
  shopAddress,
  watermark,
  onSaveWithStock,
  onReceiveDeposit,
  onReceiveTicket,
  onRejectTicket,
  onOpenWhatsAppChat,
  onRequestConfirm,
  onNotify,
}: TicketsViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('الكل');
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [rejectTarget, setRejectTarget] = useState<Ticket | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [rejectReturned, setRejectReturned] = useState(false);
  const [restoreStockOnReject, setRestoreStockOnReject] = useState(true);

  // Ticket Form State
  const [ticketNumber, setTicketNumber] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingCompany, setShippingCompany] = useState('');
  const [clientCategory, setClientCategory] = useState<ClientCategory>('أونلاين / شحن');
  const [status, setStatus] = useState<OrderStage>('لسه بيجهز');
  const [shippingFee, setShippingFee] = useState('0');
  const [paidAmount, setPaidAmount] = useState('0');
  const [paymentMethod, setPaymentMethod] = useState<TicketPaymentMethod>('انستاباي');
  const [notes, setNotes] = useState('');
  const [date, setDate] = useState(todayISO());
  const [orderItems, setOrderItems] = useState<TicketOrderItem[]>([]);

  // Inline Product Picker inside modal
  const [pickerMode, setPickerMode] = useState<'inventory' | 'manual'>('inventory');
  const [pickerProductId, setPickerProductId] = useState('');
  const [pickerColorId, setPickerColorId] = useState('');
  const [pickerQty, setPickerQty] = useState('1');
  const [pickerPrice, setPickerPrice] = useState('');
  const [manualItemName, setManualItemName] = useState('');
  const [manualItemColor, setManualItemColor] = useState('');
  const [manualItemPrice, setManualItemPrice] = useState('');
  const [manualItemQty, setManualItemQty] = useState('1');

  // When editing an existing ticket, compute "available stock" including the ticket's own previously deducted items!
  const availablePartsForForm = useMemo(() => {
    if (!editingId) return parts;
    const origTicket = tickets.find((t) => t.id === editingId);
    if (!origTicket || !origTicket.stockDeducted || !origTicket.items?.length) return parts;
    return applyOrderItemsStockDelta(parts, origTicket.items, 'restore');
  }, [parts, editingId, tickets]);

  const selectedProduct = useMemo(
    () => availablePartsForForm.find((p) => p.id === pickerProductId) || null,
    [availablePartsForForm, pickerProductId]
  );

  const selectedProductHasColors = Boolean(
    selectedProduct?.hasColors &&
      selectedProduct.colorVariants &&
      selectedProduct.colorVariants.length > 0
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortByDateDesc(tickets)
      .filter((t) => !t.rejected && t.status !== 'مرتجع')
      .filter((t) => {
        if (statusFilter !== 'الكل' && t.status !== statusFilter) return false;
        if (!q) return true;
        return (
          t.ticketNumber.toLowerCase().includes(q) ||
          t.customerName.toLowerCase().includes(q) ||
          (t.customerPhone || '').toLowerCase().includes(q) ||
          (t.shippingAddress || '').toLowerCase().includes(q) ||
          (t.model || '').toLowerCase().includes(q) ||
          (t.paymentMethod || '').toLowerCase().includes(q) ||
          (t.issue || '').toLowerCase().includes(q)
        );
      });
  }, [tickets, search, statusFilter]);

  const totals = useMemo(() => {
    let totalOrders = 0;
    let totalPaid = 0;
    let totalRemaining = 0;
    let totalShipping = 0;
    for (const t of filtered) {
      const c = Math.max(0, Number(t.cost) || 0);
      const paid = Math.min(c, Math.max(0, Number(t.deposit) || 0));
      const rem = t.postedToIncome ? 0 : Math.max(0, c - paid);
      totalOrders += c;
      totalPaid += paid;
      totalRemaining += rem;
      totalShipping += Math.max(0, Number(t.shippingFee) || 0);
    }
    return { totalOrders, totalPaid, totalRemaining, totalShipping };
  }, [filtered]);

  const itemsSubtotal = useMemo(
    () => orderItems.reduce((sum, item) => sum + item.lineTotal, 0),
    [orderItems]
  );

  const parsedShippingFee = Math.max(0, Number(shippingFee) || 0);
  const grandTotal = itemsSubtotal + parsedShippingFee;
  const parsedPaidAmount = Math.min(grandTotal, Math.max(0, Number(paidAmount) || 0));
  const remainingAmount = Math.max(0, grandTotal - parsedPaidAmount);

  const uniqueCustomerSuggestions = useMemo(() => {
    const map = new Map<string, { phone: string; address: string }>();
    for (const t of tickets) {
      const name = t.customerName.trim();
      if (name && !map.has(name)) {
        map.set(name, { phone: t.customerPhone || '', address: t.shippingAddress || '' });
      }
    }
    return Array.from(map.entries()).map(([name, info]) => ({ name, ...info }));
  }, [tickets]);

  const openAddModal = () => {
    setEditingId(null);
    setTicketNumber(generateNextOrderNumber(tickets));
    setCustomerName('');
    setCustomerPhone('');
    setShippingAddress('');
    setShippingCompany('');
    setClientCategory('أونلاين / شحن');
    setStatus('لسه بيجهز');
    setShippingFee('0');
    setPaidAmount('0');
    setPaymentMethod('انستاباي');
    setNotes('');
    setDate(todayISO());
    setOrderItems([]);
    setPickerMode('inventory');
    setPickerProductId('');
    setPickerColorId('');
    setPickerQty('1');
    setPickerPrice('');
    setManualItemName('');
    setManualItemColor('');
    setManualItemPrice('');
    setManualItemQty('1');
    setModalOpen(true);
  };

  const openEditModal = (t: Ticket) => {
    setEditingId(t.id);
    setTicketNumber(t.ticketNumber);
    setCustomerName(t.customerName);
    setCustomerPhone(t.customerPhone || '');
    setShippingAddress(t.shippingAddress || '');
    setShippingCompany(t.fabricType || t.technician || '');
    setClientCategory(t.clientCategory || 'أونلاين / شحن');
    setStatus(t.status === 'مرتجع' ? 'لسه بيجهز' : t.status);
    setShippingFee(String(t.shippingFee ?? 0));
    setPaidAmount(String(t.deposit ?? 0));
    setPaymentMethod(t.paymentMethod || 'انستاباي');
    setNotes(t.notes || '');
    setDate(t.date || todayISO());
    setOrderItems(t.items ? t.items.map((item) => ({ ...item })) : []);
    setPickerMode('inventory');
    setPickerProductId('');
    setPickerColorId('');
    setPickerQty('1');
    setPickerPrice('');
    setModalOpen(true);
  };

  const handleSelectPickerProduct = (prodId: string) => {
    setPickerProductId(prodId);
    const prod = availablePartsForForm.find((p) => p.id === prodId);
    if (!prod) {
      setPickerColorId('');
      setPickerPrice('');
      return;
    }
    setPickerPrice(String(prod.sellPrice || 0));
    setPickerQty('1');
    if (prod.hasColors && prod.colorVariants && prod.colorVariants.length > 0) {
      const firstAvail = prod.colorVariants.find((v) => v.quantity > 0) || prod.colorVariants[0];
      setPickerColorId(firstAvail.id);
    } else {
      setPickerColorId('');
    }
  };

  const handleAddInventoryItem = () => {
    if (!selectedProduct) {
      onNotify('error', 'اختر منتجاً من القائمة أولاً');
      return;
    }
    const qty = Math.max(1, Math.floor(Number(pickerQty) || 1));
    const unitPrice = Math.max(0, Number(pickerPrice) || Number(selectedProduct.sellPrice) || 0);

    // Check already-added qty in this ticket for the same product + color
    let maxAvail = getProductTotalStock(selectedProduct);
    let chosenVariant = undefined;

    if (selectedProductHasColors) {
      chosenVariant = selectedProduct.colorVariants?.find((v) => v.id === pickerColorId);
      if (!chosenVariant) {
        onNotify('error', 'اختر لون القطعة المطلوبة أولاً');
        return;
      }
      maxAvail = chosenVariant.quantity;
    }

    const alreadyInOrder = orderItems
      .filter(
        (item) =>
          item.productId === selectedProduct.id &&
          (chosenVariant ? item.colorVariantId === chosenVariant.id : !item.colorVariantId)
      )
      .reduce((s, item) => s + item.quantity, 0);

    if (alreadyInOrder + qty > maxAvail) {
      onNotify(
        'error',
        `الكمية غير كافية في المخزون! المتاح من "${selectedProduct.name}${
          chosenVariant ? ` (${chosenVariant.colorName})` : ''
        }" هو ${Math.max(0, maxAvail - alreadyInOrder)} فقط`
      );
      return;
    }

    const existingIdx = orderItems.findIndex(
      (item) =>
        item.productId === selectedProduct.id &&
        (chosenVariant ? item.colorVariantId === chosenVariant.id : !item.colorVariantId) &&
        item.unitPrice === unitPrice
    );

    if (existingIdx >= 0) {
      setOrderItems((prev) =>
        prev.map((item, i) => {
          if (i !== existingIdx) return item;
          const nextQty = item.quantity + qty;
          return { ...item, quantity: nextQty, lineTotal: nextQty * item.unitPrice };
        })
      );
    } else {
      setOrderItems((prev) => [
        ...prev,
        {
          id: uid('li'),
          productId: selectedProduct.id,
          productName: selectedProduct.name,
          colorVariantId: chosenVariant?.id,
          colorName: chosenVariant?.colorName,
          colorHex: chosenVariant?.colorHex,
          quantity: qty,
          unitPrice,
          lineTotal: qty * unitPrice,
        },
      ]);
    }

    setPickerQty('1');
  };

  const handleAddManualItem = () => {
    if (!manualItemName.trim()) {
      onNotify('error', 'اكتب اسم المنتج أو اللعبة أولاً');
      return;
    }
    const qty = Math.max(1, Math.floor(Number(manualItemQty) || 1));
    const unitPrice = Math.max(0, Number(manualItemPrice) || 0);
    setOrderItems((prev) => [
      ...prev,
      {
        id: uid('li'),
        productName: manualItemName.trim(),
        colorName: manualItemColor.trim() || undefined,
        quantity: qty,
        unitPrice,
        lineTotal: qty * unitPrice,
      },
    ]);
    setManualItemName('');
    setManualItemColor('');
    setManualItemPrice('');
    setManualItemQty('1');
  };

  const handleRemoveOrderItem = (id: string) => {
    setOrderItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleQuickStatusChange = (ticket: Ticket, nextStatus: OrderStage) => {
    if (nextStatus === 'مرتجع') {
      openRejectModal(ticket);
      return;
    }
    if (nextStatus === 'تم التسليم' && !ticket.postedToIncome) {
      onReceiveTicket(ticket);
      return;
    }
    onSaveWithStock(
      tickets.map((t) => (t.id === ticket.id ? { ...t, status: nextStatus } : t)),
      parts
    );
    onNotify('success', `تم تغيير حالة تذكرة ${ticket.ticketNumber} إلى «${nextStatus}»`);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!customerName.trim()) {
      onNotify('error', 'يرجى إدخال اسم العميل');
      return;
    }
    if (orderItems.length === 0) {
      onNotify('error', 'أضف منتجاً واحداً على الأقل إلى التذكرة');
      return;
    }

    const totalPieces = orderItems.reduce((s, item) => s + item.quantity, 0);
    const summaryText = summarizeOrderItems(orderItems);
    const hasLinkedInventory = orderItems.some((item) => Boolean(item.productId));

    // Reconcile shop stock!
    let nextParts = parts;
    if (editingId) {
      const prevTicket = tickets.find((t) => t.id === editingId);
      if (prevTicket?.stockDeducted && prevTicket.items?.length) {
        nextParts = applyOrderItemsStockDelta(nextParts, prevTicket.items, 'restore');
      }
      if (hasLinkedInventory) {
        nextParts = applyOrderItemsStockDelta(nextParts, orderItems, 'deduct');
      }

      const updatedTickets = tickets.map((t) =>
        t.id === editingId
          ? {
              ...t,
              ticketNumber: ticketNumber.trim() || t.ticketNumber,
              customerName: customerName.trim(),
              customerPhone: customerPhone.trim(),
              shippingAddress: shippingAddress.trim(),
              fabricType: shippingCompany.trim(),
              technician: shippingCompany.trim(),
              clientCategory,
              model: summaryText,
              issue: summaryText,
              items: orderItems,
              itemsSubtotal,
              shippingFee: parsedShippingFee,
              unitsCount: totalPieces,
              totalPieces,
              cost: grandTotal,
              deposit: parsedPaidAmount,
              paymentMethod,
              status,
              stockDeducted: hasLinkedInventory,
              notes: notes.trim(),
              date,
            }
          : t
      );
      onSaveWithStock(updatedTickets, nextParts);
      onNotify('success', 'تم تحديث التذكرة وتعديل كميات المنتجات في المخزون تلقائياً');
    } else {
      if (hasLinkedInventory) {
        nextParts = applyOrderItemsStockDelta(nextParts, orderItems, 'deduct');
      }
      const newTicket: Ticket = {
        id: uid('tkt'),
        ticketNumber: ticketNumber.trim() || generateNextOrderNumber(tickets),
        customerName: customerName.trim(),
        customerPhone: customerPhone.trim(),
        shippingAddress: shippingAddress.trim(),
        clientCategory,
        deviceType: 'طلب ألعاب سحرية',
        model: summaryText,
        fabricType: shippingCompany.trim(),
        technician: shippingCompany.trim(),
        accessories: orderItems
          .filter((i) => i.colorName)
          .map((i) => `${i.productName}: ${i.colorName}`)
          .join(' · '),
        items: orderItems,
        itemsSubtotal,
        shippingFee: parsedShippingFee,
        unitType: 'قطعة',
        unitsCount: totalPieces,
        piecesPerUnit: 1,
        totalPieces,
        issue: summaryText,
        cost: grandTotal,
        deposit: parsedPaidAmount,
        paymentMethod,
        depositPosted: false,
        status,
        deliveryDate: date,
        postedToIncome: false,
        stockDeducted: hasLinkedInventory,
        stockRestored: false,
        notes: notes.trim(),
        date,
        createdAt: Date.now(),
      };
      onSaveWithStock([newTicket, ...tickets], nextParts);
      onNotify(
        'success',
        hasLinkedInventory
          ? 'تم إنشاء التذكرة وخصم المنتجات والألوان من مخزون المحل تلقائياً'
          : 'تم إنشاء التذكرة بنجاح'
      );
    }

    setModalOpen(false);
  };

  const openRejectModal = (t: Ticket) => {
    setRejectTarget(t);
    setRejectReason('');
    setRejectReturned(false);
    setRestoreStockOnReject(Boolean(t.stockDeducted && !t.stockRestored));
  };

  const handleConfirmReject = (e: FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    const reason = rejectReason.trim() || 'مرتجع من شركة الشحن';
    onRejectTicket(rejectTarget.id, reason, rejectReturned, restoreStockOnReject);
    setRejectTarget(null);
  };

  const handleDelete = (t: Ticket) => {
    onRequestConfirm(
      'حذف تذكرة طلب',
      `هل أنت متأكد من حذف التذكرة رقم ${t.ticketNumber}؟${
        t.stockDeducted && !t.stockRestored
          ? ' سيتم إرجاع المنتجات المخصومة إلى مخزون المحل تلقائياً.'
          : ''
      }`,
      () => {
        const nextParts =
          t.stockDeducted && !t.stockRestored && t.items?.length
            ? applyOrderItemsStockDelta(parts, t.items, 'restore')
            : parts;
        onSaveWithStock(
          tickets.filter((item) => item.id !== t.id),
          nextParts
        );
        onNotify('success', 'تم حذف التذكرة وتحديث المخزون');
      }
    );
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold">تذاكر الطلبات والشحن</h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            التذاكر: <strong className="tabular-nums">{filtered.length}</strong> · الإجمالي بالشحن:{' '}
            <span className="tabular-nums font-bold" style={{ color: 'var(--primary)' }}>
              {formatMoney(totals.totalOrders)}
            </span>{' '}
            · المدفوع: <span className="tabular-nums font-bold text-emerald-400">{formatMoney(totals.totalPaid)}</span> · المتبقي:{' '}
            <span className="tabular-nums font-bold text-amber-400">{formatMoney(totals.totalRemaining)}</span>
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PrintExportMenu
            onNotify={onNotify}
            getPayload={() => ({
              title: 'تقرير تذاكر وطلبات محل مصطفى ماجك',
              filenameBase: 'mostafa_magic_tickets',
              watermark,
              appName,
              appSubtitle,
              customLogo,
              columns: [
                { key: 'ticketNumber', label: 'رقم التذكرة' },
                { key: 'customerName', label: 'العميل' },
                { key: 'phone', label: 'الرقم' },
                { key: 'items', label: 'المنتجات والألوان' },
                { key: 'shipping', label: 'الشحن' },
                { key: 'total', label: 'الإجمالي' },
                { key: 'paid', label: 'المدفوع' },
                { key: 'remaining', label: 'المتبقي' },
                { key: 'status', label: 'الحالة' },
              ],
              rows: filtered.map((t) => {
                const paid = Math.min(t.cost, Number(t.deposit) || 0);
                const rem = t.postedToIncome ? 0 : Math.max(0, t.cost - paid);
                return {
                  ticketNumber: t.ticketNumber,
                  customerName: t.customerName,
                  phone: t.customerPhone || '—',
                  items: t.model || t.issue,
                  shipping: formatMoney(t.shippingFee || 0),
                  total: formatMoney(t.cost),
                  paid: `${formatMoney(paid)} (${t.paymentMethod || '—'})`,
                  remaining: formatMoney(rem),
                  status: t.status,
                };
              }),
              totalsLabel: 'إجمالي قيمة التذاكر (شامل الشحن)',
              totalsValue: formatMoney(totals.totalOrders),
              summaryRows: [
                { label: 'إجمالي الشحن', value: formatMoney(totals.totalShipping) },
                { label: 'إجمالي المدفوع', value: formatMoney(totals.totalPaid) },
                { label: 'المتبقي عند الاستلام', value: formatMoney(totals.totalRemaining) },
              ],
            })}
          />
          <button
            type="button"
            onClick={openAddModal}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold text-slate-950 whitespace-nowrap shrink-0 cursor-pointer hover:brightness-110"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <Plus className="w-4 h-4" />
            <span>تذكرة عميل جديدة</span>
          </button>
        </div>
      </div>

      {/* Search & Status Tabs */}
      <div
        className="theme-card rounded-xl border p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث برقم التذكرة، اسم العميل، الرقم، المنتج، أو طريقة الدفع..."
            className="w-full pr-9 pl-3 py-2 rounded-lg border text-sm focus:outline-none"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
          {['الكل', ...STAGE_OPTIONS].map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                statusFilter === st ? 'text-slate-950' : 'hover:bg-white/5'
              }`}
              style={
                statusFilter === st
                  ? { backgroundColor: 'var(--primary)' }
                  : { color: 'var(--text-muted)' }
              }
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Tickets Table */}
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
                <th className="py-3 px-3 font-semibold">التذكرة</th>
                <th className="py-3 px-3 font-semibold">العميل</th>
                <th className="py-3 px-3 font-semibold">المنتجات والألوان</th>
                <th className="py-3 px-3 font-semibold">الحساب والشحن</th>
                <th className="py-3 px-3 font-semibold">المدفوع والطريقة</th>
                <th className="py-3 px-3 font-semibold">الحالة</th>
                <th className="py-3 px-3 font-semibold text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-sm"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    لا توجد تذاكر مطابقة لبحثك. اضغط «تذكرة عميل جديدة» لبدء البيع وخصم المخزون تلقائياً.
                  </td>
                </tr>
              ) : (
                filtered.map((t) => {
                  const total = Math.max(0, Number(t.cost) || 0);
                  const ship = Math.max(0, Number(t.shippingFee) || 0);
                  const paid = Math.min(total, Math.max(0, Number(t.deposit) || 0));
                  const rem = t.postedToIncome ? 0 : Math.max(0, total - paid);
                  const items = t.items || [];

                  return (
                    <tr
                      key={t.id}
                      className="border-b last:border-b-0 hover:bg-white/5 transition-colors"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <td className="py-3 px-3 font-mono-num whitespace-nowrap">
                        <div className="font-bold" style={{ color: 'var(--primary)' }}>
                          {t.ticketNumber}
                        </div>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {t.date}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold">{t.customerName}</div>
                        <div className="flex flex-wrap items-center gap-2 text-[11px] mt-0.5">
                          {t.customerPhone && (
                            <span className="flex items-center gap-1 font-mono-num text-cyan-300/90">
                              <Phone className="w-3 h-3 shrink-0" />
                              {t.customerPhone}
                            </span>
                          )}
                          {t.shippingAddress && (
                            <span style={{ color: 'var(--text-muted)' }}>{t.shippingAddress}</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 max-w-xs">
                        {items.length > 0 ? (
                          <div className="space-y-1">
                            {items.map((item) => (
                              <div key={item.id} className="text-xs flex items-center gap-1.5 flex-wrap">
                                <span className="font-bold tabular-nums">{item.quantity}×</span>
                                <span>{item.productName}</span>
                                {item.colorName && (
                                  <span
                                    className="inline-flex items-center gap-1 text-[10px]"
                                    style={{ color: 'var(--text-muted)' }}
                                  >
                                    {item.colorHex && (
                                      <span
                                        className="w-2 h-2 rounded-full border border-white/30"
                                        style={{ backgroundColor: item.colorHex }}
                                      />
                                    )}
                                    ({item.colorName})
                                  </span>
                                )}
                              </div>
                            ))}
                          </div>
                        ) : (
                          <div className="text-xs">{t.model || t.issue}</div>
                        )}
                      </td>
                      <td className="py-3 px-3 tabular-nums whitespace-nowrap">
                        <div className="font-extrabold">{formatMoney(total)}</div>
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          شحن: {formatMoney(ship)}
                          {t.fabricType ? ` · ${t.fabricType}` : ''}
                        </div>
                      </td>
                      <td className="py-3 px-3 tabular-nums whitespace-nowrap">
                        <div className="text-emerald-400 font-bold">
                          {paid > 0 ? formatMoney(paid) : '0 ج.م'}
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {t.paymentMethod || 'لم يدفع بعد'}
                        </div>
                        {!t.postedToIncome && rem > 0 ? (
                          <div className="text-[11px] font-bold text-amber-400">
                            متبقي: {formatMoney(rem)}
                          </div>
                        ) : (
                          <div className="text-[11px] font-semibold text-emerald-400">
                            خالص ✓
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <select
                          value={t.status}
                          onChange={(e) => handleQuickStatusChange(t, e.target.value as OrderStage)}
                          className={`px-2 py-1 rounded-lg border text-xs font-bold cursor-pointer ${
                            t.status === 'تم التسليم'
                              ? 'text-emerald-400 border-emerald-500/40 bg-emerald-500/10'
                              : t.status === 'لسه بيتسلم'
                              ? 'text-sky-300 border-sky-500/40 bg-sky-500/10'
                              : 'text-amber-300 border-amber-500/40 bg-amber-500/10'
                          }`}
                        >
                          <option value="لسه بيجهز">لسه بيجهز</option>
                          <option value="لسه بيتسلم">لسه بيتسلم</option>
                          <option value="تم التسليم">تم التسليم</option>
                          <option value="مرتجع">مرتجع</option>
                        </select>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex flex-wrap items-center justify-center gap-1">
                          <button
                            type="button"
                            onClick={() =>
                              printTicketReceipt({
                                ...t,
                                shopPhone,
                                shopAddress,
                                watermark,
                                appName,
                                customLogo,
                              })
                            }
                            className="p-1.5 rounded-lg hover:bg-white/10 text-sky-400 cursor-pointer"
                            title="طباعة فاتورة العميل A5"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onOpenWhatsAppChat?.(
                                t.customerName,
                                t.customerPhone || '',
                                t.ticketNumber
                              )
                            }
                            className="p-1.5 rounded-lg hover:bg-white/10 text-emerald-400 cursor-pointer"
                            title="فتح واتساب العميل"
                          >
                            <MessageCircle className="w-4 h-4" />
                          </button>
                          {paid > 0 && !t.depositPosted && !t.postedToIncome && (
                            <button
                              type="button"
                              onClick={() => onReceiveDeposit(t)}
                              className="flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold bg-amber-400/20 text-amber-300 border border-amber-400/40 hover:bg-amber-400/30 whitespace-nowrap cursor-pointer"
                              title="ترحيل المبلغ المدفوع لسجل الدخل"
                            >
                              <Banknote className="w-3.5 h-3.5" />
                              <span>ترحيل المدفوع</span>
                            </button>
                          )}
                          {!t.postedToIncome && (
                            <button
                              type="button"
                              onClick={() => onReceiveTicket(t)}
                              className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 whitespace-nowrap cursor-pointer"
                              title="تسليم الطلب وتحصيل المتبقي"
                            >
                              <CheckCircle className="w-3.5 h-3.5" />
                              <span>{rem > 0 ? 'تسليم وتحصيل' : 'تم التسليم'}</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => openRejectModal(t)}
                            className="flex items-center gap-1 px-2 py-1.5 rounded-lg text-xs font-bold border border-rose-500/40 bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 whitespace-nowrap cursor-pointer"
                            title="تحويل لمرتجع شركة الشحن"
                          >
                            <Ban className="w-3.5 h-3.5" />
                            <span>مرتجع</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(t)}
                            className="p-1.5 rounded-lg hover:bg-white/10 text-cyan-400 cursor-pointer"
                            title="تعديل"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDelete(t)}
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

      {/* Add / Edit Ticket Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4 overflow-y-auto">
          <div
            className="w-full max-w-3xl rounded-2xl border p-5 sm:p-6 shadow-2xl animate-[elgeniusFadeUp_0.2s_ease-out] my-6"
            style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-extrabold flex items-center gap-2">
                <ShoppingBag className="w-5 h-5" style={{ color: 'var(--primary)' }} />
                <span>{editingId ? 'تعديل تذكرة عميل' : 'إنشاء تذكرة عميل جديدة'}</span>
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
              {/* Row 1: Ticket #, Date, Status, Category */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    رقم التذكرة
                  </label>
                  <input
                    type="text"
                    value={ticketNumber}
                    onChange={(e) => setTicketNumber(e.target.value)}
                    required
                    className="w-full px-3 py-2 rounded-lg border text-sm font-mono-num"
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
                    className="w-full px-3 py-2 rounded-lg border text-sm font-mono-num"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    حالة الطلب
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as OrderStage)}
                    className="w-full px-3 py-2 rounded-lg border text-sm font-semibold"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  >
                    {STAGE_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {st}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    نوع الطلب
                  </label>
                  <select
                    value={clientCategory}
                    onChange={(e) => setClientCategory(e.target.value as ClientCategory)}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  >
                    {CLIENT_CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 2: Customer info */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    اسم العميل *
                  </label>
                  <input
                    type="text"
                    list="mm-customers-list"
                    value={customerName}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomerName(val);
                      const match = uniqueCustomerSuggestions.find((c) => c.name === val.trim());
                      if (match) {
                        if (match.phone && !customerPhone) setCustomerPhone(match.phone);
                        if (match.address && !shippingAddress) setShippingAddress(match.address);
                      }
                    }}
                    placeholder="اكتب اسم العميل"
                    required
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                  <datalist id="mm-customers-list">
                    {uniqueCustomerSuggestions.map((c) => (
                      <option key={c.name} value={c.name} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    رقم الهاتف / الواتساب
                  </label>
                  <input
                    type="tel"
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="010xxxxxxxx"
                    className="w-full px-3 py-2 rounded-lg border text-sm font-mono-num"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    العنوان / المحافظة (اختياري)
                  </label>
                  <input
                    type="text"
                    value={shippingAddress}
                    onChange={(e) => setShippingAddress(e.target.value)}
                    placeholder="مثال: المعادي — القاهرة"
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    شركة الشحن / المندوب (اختياري)
                  </label>
                  <input
                    type="text"
                    value={shippingCompany}
                    onChange={(e) => setShippingCompany(e.target.value)}
                    placeholder="مثال: بوسطة، أرامكس، مندوب خاص"
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              </div>

              {/* Product Picker (linked directly to shop inventory!) */}
              <div
                className="rounded-xl border p-4 space-y-3"
                style={{ backgroundColor: 'var(--bg-panel-alt)', borderColor: 'var(--primary)' }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-bold" style={{ color: 'var(--primary)' }}>
                    <Package className="w-4 h-4" />
                    <span>العميل هياخد إيه؟ (تُخصم الكميات والألوان من المخزون تلقائياً)</span>
                  </div>
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-black/25">
                    <button
                      type="button"
                      onClick={() => setPickerMode('inventory')}
                      className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                        pickerMode === 'inventory' ? 'text-slate-950' : 'text-slate-300'
                      }`}
                      style={pickerMode === 'inventory' ? { backgroundColor: 'var(--primary)' } : undefined}
                    >
                      من منتجات المحل
                    </button>
                    <button
                      type="button"
                      onClick={() => setPickerMode('manual')}
                      className={`px-2.5 py-1 rounded text-[11px] font-bold cursor-pointer ${
                        pickerMode === 'manual' ? 'text-slate-950' : 'text-slate-300'
                      }`}
                      style={pickerMode === 'manual' ? { backgroundColor: 'var(--primary)' } : undefined}
                    >
                      بند يدوي
                    </button>
                  </div>
                </div>

                {pickerMode === 'inventory' ? (
                  <div className="space-y-2.5">
                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                      <div className="sm:col-span-6">
                        <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                          اختر المنتج من المحل
                        </label>
                        <select
                          value={pickerProductId}
                          onChange={(e) => handleSelectPickerProduct(e.target.value)}
                          className="w-full px-3 py-2 rounded-lg border text-xs sm:text-sm"
                          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                        >
                          <option value="">-- اختر منتجاً --</option>
                          {availablePartsForForm.map((p) => {
                            const total = getProductTotalStock(p);
                            return (
                              <option key={p.id} value={p.id} disabled={total === 0}>
                                {p.name} — {formatMoney(p.sellPrice)} (متاح: {total})
                              </option>
                            );
                          })}
                        </select>
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                          الكمية
                        </label>
                        <input
                          type="number"
                          min="1"
                          value={pickerQty}
                          onChange={(e) => setPickerQty(e.target.value)}
                          className="w-full px-2.5 py-2 rounded-lg border text-xs sm:text-sm tabular-nums"
                          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                          سعر الوحدة
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="any"
                          value={pickerPrice}
                          onChange={(e) => setPickerPrice(e.target.value)}
                          placeholder="السعر"
                          className="w-full px-2.5 py-2 rounded-lg border text-xs sm:text-sm tabular-nums"
                          style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                        />
                      </div>
                      <div className="sm:col-span-2">
                        <button
                          type="button"
                          onClick={handleAddInventoryItem}
                          className="w-full py-2 rounded-lg text-xs font-extrabold text-slate-950 cursor-pointer hover:brightness-110"
                          style={{ backgroundColor: 'var(--primary)' }}
                        >
                          + إضافة
                        </button>
                      </div>
                    </div>

                    {/* Color selector when product has colored variants! */}
                    {selectedProductHasColors && (
                      <div className="space-y-1.5 pt-1">
                        <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                          اختر لون القطعة:
                        </div>
                        <div className="flex flex-wrap gap-2">
                          {selectedProduct!.colorVariants!.map((v) => {
                            const active = pickerColorId === v.id;
                            const outOfStock = v.quantity <= 0;
                            return (
                              <button
                                key={v.id}
                                type="button"
                                disabled={outOfStock}
                                onClick={() => setPickerColorId(v.id)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer transition-all disabled:opacity-40 disabled:cursor-not-allowed ${
                                  active ? 'ring-2 ring-amber-400 border-amber-400' : ''
                                }`}
                                style={{
                                  backgroundColor: active ? 'rgba(245, 158, 11, 0.16)' : 'var(--bg-input)',
                                  borderColor: active ? 'var(--primary)' : 'var(--border-subtle)',
                                }}
                              >
                                <span
                                  className="w-3 h-3 rounded-full border border-white/40"
                                  style={{ backgroundColor: v.colorHex }}
                                />
                                <span>{v.colorName}</span>
                                <span className="tabular-nums text-[11px] opacity-80">
                                  ({v.quantity})
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                        اسم الصنف اليدوي
                      </label>
                      <input
                        type="text"
                        value={manualItemName}
                        onChange={(e) => setManualItemName(e.target.value)}
                        placeholder="مثال: خدعة عملة خاصة"
                        className="w-full px-2.5 py-2 rounded-lg border text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                        اللون (اختياري)
                      </label>
                      <input
                        type="text"
                        value={manualItemColor}
                        onChange={(e) => setManualItemColor(e.target.value)}
                        placeholder="أحمر..."
                        className="w-full px-2.5 py-2 rounded-lg border text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                        الكمية
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={manualItemQty}
                        onChange={(e) => setManualItemQty(e.target.value)}
                        className="w-full px-2.5 py-2 rounded-lg border text-xs tabular-nums"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                        سعر الوحدة
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="any"
                        value={manualItemPrice}
                        onChange={(e) => setManualItemPrice(e.target.value)}
                        placeholder="0"
                        className="w-full px-2.5 py-2 rounded-lg border text-xs tabular-nums"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <button
                        type="button"
                        onClick={handleAddManualItem}
                        className="w-full py-2 rounded-lg text-xs font-extrabold text-slate-950 cursor-pointer hover:brightness-110"
                        style={{ backgroundColor: 'var(--primary)' }}
                      >
                        + إضافة
                      </button>
                    </div>
                  </div>
                )}

                {/* Added Order Items List */}
                {orderItems.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                    {orderItems.map((item) => (
                      <div
                        key={item.id}
                        className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="flex items-center gap-2 font-semibold">
                          <span className="tabular-nums font-bold" style={{ color: 'var(--primary)' }}>
                            {item.quantity}×
                          </span>
                          <span>{item.productName}</span>
                          {item.colorName && (
                            <span className="inline-flex items-center gap-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              {item.colorHex && (
                                <span
                                  className="w-2.5 h-2.5 rounded-full border border-white/30"
                                  style={{ backgroundColor: item.colorHex }}
                                />
                              )}
                              ({item.colorName})
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                            {formatMoney(item.unitPrice)} للواحدة
                          </span>
                          <strong className="tabular-nums text-emerald-400">
                            {formatMoney(item.lineTotal)}
                          </strong>
                          <button
                            type="button"
                            onClick={() => handleRemoveOrderItem(item.id)}
                            className="p-1 rounded hover:bg-rose-500/15 text-rose-400 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Financial Summary: Subtotal + Shipping + Paid + Method + Remaining */}
              <div
                className="rounded-xl border p-4 space-y-3"
                style={{ backgroundColor: 'var(--bg-panel-alt)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2 text-xs font-bold text-amber-300">
                  <Truck className="w-4 h-4" />
                  <span>الحساب ومصاريف الشحن والدفع (تحويل انستاباي / فودافون كاش / نقدي)</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                      إجمالي المنتجات
                    </label>
                    <div
                      className="px-3 py-2 rounded-lg border text-sm font-bold tabular-nums"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    >
                      {formatMoney(itemsSubtotal)}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                      مصاريف الشحن (ج.م)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={shippingFee}
                      onChange={(e) => setShippingFee(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border text-sm font-bold tabular-nums"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1 text-emerald-400">
                      دفع كام؟ (ج.م)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="any"
                      value={paidAmount}
                      onChange={(e) => setPaidAmount(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border text-sm font-bold tabular-nums text-emerald-300"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1 text-cyan-300">
                      طريقة الدفع / التحويل
                    </label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as TicketPaymentMethod)}
                      className="w-full px-2.5 py-2 rounded-lg border text-xs sm:text-sm font-bold"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    >
                      {PAYMENT_OPTIONS.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t text-xs sm:text-sm" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div>
                    الإجمالي الكلي بالشحن:{' '}
                    <strong className="tabular-nums text-base" style={{ color: 'var(--primary)' }}>
                      {formatMoney(grandTotal)}
                    </strong>
                  </div>
                  <div>
                    المتبقي عند الاستلام:{' '}
                    <strong className={`tabular-nums text-base ${remainingAmount > 0 ? 'text-amber-400' : 'text-emerald-400'}`}>
                      {remainingAmount > 0 ? formatMoney(remainingAmount) : 'مدفوع بالكامل ✓'}
                    </strong>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  ملاحظات إضافية (اختياري)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="مثال: رقم التحويل، موعد مناسب للتوصيل..."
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
                  className="px-6 py-2 rounded-lg text-sm font-extrabold text-slate-950 cursor-pointer hover:brightness-110"
                  style={{ backgroundColor: 'var(--primary)' }}
                >
                  {editingId ? 'حفظ التعديل وتحديث المخزون' : 'حفظ التذكرة وخصم المخزون'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Return from Shipping Modal */}
      {rejectTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <form
            onSubmit={handleConfirmReject}
            className="w-full max-w-md rounded-2xl border border-rose-500/40 p-6 shadow-2xl space-y-4 animate-[elgeniusFadeUp_0.2s_ease-out]"
            style={{ backgroundColor: 'var(--bg-panel)' }}
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-rose-400 flex items-center gap-2">
                <Ban className="w-5 h-5" />
                <span>تحويل تذكرة {rejectTarget.ticketNumber} إلى مرتجع</span>
              </h3>
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="p-1 rounded hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {REJECT_REASONS.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRejectReason(r)}
                  className="text-[11px] px-2.5 py-1 rounded-lg border hover:bg-white/10 cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  {r}
                </button>
              ))}
            </div>

            <input
              type="text"
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="سبب رجوع الشحنة..."
              className="w-full px-3 py-2 rounded-lg border text-sm"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            />

            {rejectTarget.stockDeducted && !rejectTarget.stockRestored && (
              <label className="flex items-center gap-2.5 text-xs font-semibold cursor-pointer p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/30">
                <input
                  type="checkbox"
                  checked={restoreStockOnReject}
                  onChange={(e) => setRestoreStockOnReject(e.target.checked)}
                  className="w-4 h-4 accent-emerald-400"
                />
                <span>إرجاع المنتجات المخصومة تلقائياً إلى مخزون المحل</span>
              </label>
            )}

            <label className="flex items-center gap-2.5 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={rejectReturned}
                onChange={(e) => setRejectReturned(e.target.checked)}
                className="w-4 h-4 accent-amber-400"
              />
              <span>تم استلام المرتجع فعلياً داخل المحل</span>
            </label>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setRejectTarget(null)}
                className="px-4 py-2 rounded-lg text-xs font-semibold border cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg text-xs font-extrabold text-white bg-rose-500 hover:bg-rose-400 cursor-pointer"
              >
                تأكيد المرتجع
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
