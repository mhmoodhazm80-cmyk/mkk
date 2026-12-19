import type {
  DailySnapshot,
  ElgeniusDB,
  InventoryColumn,
  Part,
  ProductColorVariant,
  TicketOrderItem,
} from '../types/elgenius';

import mostafaMagicLogo from '../assets/images/mostafa_magic_logo_1797650809862.jpg';

export const DB_STORAGE_KEY = 'mostafa_magic_db_v1';
export const DAILY_SNAPSHOTS_KEY = 'mostafa_magic_daily_snapshots_v1';
export const DEFAULT_LOGO_SRC = mostafaMagicLogo;
export const LOGO_SRC = DEFAULT_LOGO_SRC;

export function getActiveLogo(customLogo?: string): string {
  return customLogo && customLogo.trim().startsWith('data:image/')
    ? customLogo.trim()
    : DEFAULT_LOGO_SRC;
}

export function uid(prefix = 'id'): string {
  const rand = Math.random().toString(36).slice(2, 8);
  const time = Date.now().toString(36);
  return `${prefix}_${time}_${rand}`;
}

export function getProductTotalStock(part: Part): number {
  if (part.hasColors && Array.isArray(part.colorVariants) && part.colorVariants.length > 0) {
    return part.colorVariants.reduce((sum, v) => sum + Math.max(0, Number(v.quantity) || 0), 0);
  }
  return Math.max(0, Number(part.quantity) || 0);
}

/**
 * Applies a stock delta (+1 restores, -1 deducts) for an array of ticket line items.
 * Accurately updates specific color variants when colorVariantId is set.
 */
export function applyOrderItemsStockDelta(
  parts: Part[],
  items: TicketOrderItem[],
  direction: 'deduct' | 'restore'
): Part[] {
  if (!items || items.length === 0) return parts;
  const sign = direction === 'deduct' ? -1 : 1;

  return parts.map((p) => {
    const matched = items.filter((item) => item.productId === p.id);
    if (matched.length === 0) return p;

    if (p.hasColors && Array.isArray(p.colorVariants) && p.colorVariants.length > 0) {
      let nextVariants: ProductColorVariant[] = p.colorVariants.map((v) => ({ ...v }));
      for (const line of matched) {
        const qty = Math.max(0, Number(line.quantity) || 0);
        if (qty === 0) continue;
        const vIdx = nextVariants.findIndex(
          (v) =>
            (line.colorVariantId && v.id === line.colorVariantId) ||
            (line.colorName && v.colorName.trim() === line.colorName.trim())
        );
        if (vIdx >= 0) {
          nextVariants[vIdx] = {
            ...nextVariants[vIdx],
            quantity: Math.max(0, (Number(nextVariants[vIdx].quantity) || 0) + sign * qty),
          };
        }
      }
      const nextTotal = nextVariants.reduce((s, v) => s + Math.max(0, Number(v.quantity) || 0), 0);
      return {
        ...p,
        colorVariants: nextVariants,
        quantity: nextTotal,
      };
    }

    const totalDelta = matched.reduce((s, line) => s + Math.max(0, Number(line.quantity) || 0), 0);
    return {
      ...p,
      quantity: Math.max(0, (Number(p.quantity) || 0) + sign * totalDelta),
    };
  });
}

/**
 * Formats order items summary text cleanly for tables & WhatsApp
 */
export function summarizeOrderItems(items?: TicketOrderItem[]): string {
  if (!items || items.length === 0) return '';
  return items
    .map((item) => {
      const colorPart = item.colorName ? ` (${item.colorName})` : '';
      return `${item.quantity}× ${item.productName}${colorPart}`;
    })
    .join(' + ');
}

/**
 * XSS Sanitization helper for rendering/exporting user text safely.
 */
export function esc(value: unknown): string {
  const str = value === null || value === undefined ? '' : String(value);
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysISO(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function formatArabicDateFull(date: Date = new Date()): string {
  try {
    return new Intl.DateTimeFormat('ar-EG', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    }).format(date);
  } catch {
    return todayISO();
  }
}

export function formatMoney(val: number): string {
  const num = Number(val) || 0;
  return `${num.toLocaleString('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  })} ج.م`;
}

export function formatWhatsAppPhone(raw: string): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('00')) return digits.slice(2);
  if (digits.startsWith('0')) return `20${digits.slice(1)}`;
  if (!digits.startsWith('20') && digits.length === 10) return `20${digits}`;
  return digits;
}

export function sortByDateDesc<T extends { date?: string; createdAt?: number }>(
  items: T[]
): T[] {
  return [...items].sort((a, b) => {
    const da = a.date ? new Date(a.date).getTime() : 0;
    const db = b.date ? new Date(b.date).getTime() : 0;
    if (db !== da) return db - da;
    return (b.createdAt || 0) - (a.createdAt || 0);
  });
}

export const DEFAULT_INVENTORY_COLUMNS: InventoryColumn[] = [
  { id: 'category', label: 'التصنيف', type: 'text', isCore: true },
  { id: 'itemName', label: 'اللعبة / المنتج والألوان', type: 'text', isCore: true },
  { id: 'qty', label: 'الكمية', type: 'number', isCore: true },
  { id: 'unit', label: 'الوحدة', type: 'text' },
  { id: 'condition', label: 'الحالة / الألوان المتاحة', type: 'text' },
  { id: 'location', label: 'مكان التخزين / الرف', type: 'text' },
  { id: 'notes', label: 'ملاحظات', type: 'text' },
];

export function createDefaultDB(): ElgeniusDB {
  const today = todayISO();
  const inTwoDays = addDaysISO(2);

  return {
    parts: [
      {
        id: 'prod_seed_1',
        name: 'كوتشينة سحرية بايسيكل (Bicycle)',
        type: 'خدع كوتشينة',
        unit: 'كوتشينة',
        colorOrSpec: 'ورق مقوى انزلاق سريع للخدع',
        hasColors: true,
        colorVariants: [
          { id: 'cv_1a', colorName: 'أحمر', colorHex: '#ef4444', quantity: 14 },
          { id: 'cv_1b', colorName: 'أزرق', colorHex: '#3b82f6', quantity: 11 },
          { id: 'cv_1c', colorName: 'أسود ملكي', colorHex: '#1e293b', quantity: 6 },
        ],
        quantity: 31,
        alertThreshold: 8,
        buyPrice: 120,
        sellPrice: 220,
        date: today,
        createdAt: Date.now() - 100000,
      },
      {
        id: 'prod_seed_2',
        name: 'الإبهام السحري المضيء (Thumb Tip LED)',
        type: 'خفة يد',
        unit: 'طقم',
        colorOrSpec: 'طقم إبهامين + إضاءة مخفية',
        hasColors: true,
        colorVariants: [
          { id: 'cv_2a', colorName: 'أحمر', colorHex: '#ef4444', quantity: 9 },
          { id: 'cv_2b', colorName: 'أخضر', colorHex: '#10b981', quantity: 7 },
          { id: 'cv_2c', colorName: 'أزرق', colorHex: '#38bdf8', quantity: 5 },
          { id: 'cv_2d', colorName: 'بنفسجي', colorHex: '#8b5cf6', quantity: 3 },
        ],
        quantity: 24,
        alertThreshold: 6,
        buyPrice: 45,
        sellPrice: 95,
        date: today,
        createdAt: Date.now() - 180000,
      },
      {
        id: 'prod_seed_3',
        name: 'عصا سحرية معدنية بتفتح في ثانية',
        type: 'أدوات مسرح',
        unit: 'قطعة',
        colorOrSpec: 'ستانلس خفيف بطول 110 سم',
        hasColors: true,
        colorVariants: [
          { id: 'cv_3a', colorName: 'ذهبي', colorHex: '#f59e0b', quantity: 4 },
          { id: 'cv_3b', colorName: 'أسود', colorHex: '#0f172a', quantity: 8 },
          { id: 'cv_3c', colorName: 'فضي', colorHex: '#cbd5e1', quantity: 5 },
        ],
        quantity: 17,
        alertThreshold: 4,
        buyPrice: 160,
        sellPrice: 290,
        date: today,
        createdAt: Date.now() - 250000,
      },
      {
        id: 'prod_seed_4',
        name: 'صندوق مقلب العنكبوت الخشبي',
        type: 'مقالب',
        unit: 'علبة',
        colorOrSpec: 'عنكبوت مطاطي بيقفز عند الفتح',
        hasColors: false,
        colorVariants: [],
        quantity: 19,
        alertThreshold: 5,
        buyPrice: 55,
        sellPrice: 120,
        date: today,
        createdAt: Date.now() - 320000,
      },
      {
        id: 'prod_seed_5',
        name: 'مجموعة أكواب وكرات الإخفاء الكلاسيكية',
        type: 'ألعاب سحرية',
        unit: 'مجموعة',
        colorOrSpec: '3 أكواب + 4 كرات إسفنج',
        hasColors: false,
        colorVariants: [],
        quantity: 3,
        alertThreshold: 5,
        buyPrice: 110,
        sellPrice: 210,
        date: today,
        createdAt: Date.now() - 380000,
      },
    ],
    tickets: [
      {
        id: 'tkt_seed_1',
        ticketNumber: 'MM-1001',
        customerName: 'كريم محمد سعيد',
        customerPhone: '01012345678',
        shippingAddress: 'المعادي — القاهرة',
        clientCategory: 'أونلاين / شحن',
        deviceType: 'خدع كوتشينة',
        model: '2× كوتشينة سحرية بايسيكل (أحمر) + 1× الإبهام السحري المضيء (أحمر)',
        fabricType: 'بوسطة للشحن',
        accessories: 'ألوان محددة ومفحوصة قبل التغليف',
        items: [
          {
            id: 'li_1',
            productId: 'prod_seed_1',
            productName: 'كوتشينة سحرية بايسيكل (Bicycle)',
            colorVariantId: 'cv_1a',
            colorName: 'أحمر',
            colorHex: '#ef4444',
            quantity: 2,
            unitPrice: 220,
            lineTotal: 440,
          },
          {
            id: 'li_2',
            productId: 'prod_seed_2',
            productName: 'الإبهام السحري المضيء (Thumb Tip LED)',
            colorVariantId: 'cv_2a',
            colorName: 'أحمر',
            colorHex: '#ef4444',
            quantity: 1,
            unitPrice: 95,
            lineTotal: 95,
          },
        ],
        itemsSubtotal: 535,
        shippingFee: 65,
        unitType: 'قطعة',
        unitsCount: 3,
        piecesPerUnit: 1,
        totalPieces: 3,
        issue: '2× كوتشينة سحرية بايسيكل (أحمر) + 1× الإبهام السحري المضيء (أحمر)',
        cost: 600,
        deposit: 200,
        paymentMethod: 'انستاباي',
        depositPosted: true,
        status: 'لسه بيتسلم',
        technician: 'شركة بوسطة',
        deliveryDate: inTwoDays,
        postedToIncome: false,
        stockDeducted: true,
        stockRestored: false,
        notes: 'العميل حوّل 200 ج.م على انستاباي وباقي 400 ج.م عند الاستلام',
        date: today,
        createdAt: Date.now() - 100000,
      },
      {
        id: 'tkt_seed_2',
        ticketNumber: 'MM-1002',
        customerName: 'يوسف طارق حسن',
        customerPhone: '01198765432',
        shippingAddress: 'سموحة — الإسكندرية',
        clientCategory: 'أونلاين / شحن',
        deviceType: 'مقالب',
        model: '2× صندوق مقلب العنكبوت الخشبي + 1× عصا سحرية معدنية (ذهبي)',
        fabricType: 'أرامكس / مندوب',
        accessories: 'عصا ذهبي مفحوصة السوستة',
        items: [
          {
            id: 'li_3',
            productId: 'prod_seed_4',
            productName: 'صندوق مقلب العنكبوت الخشبي',
            quantity: 2,
            unitPrice: 120,
            lineTotal: 240,
          },
          {
            id: 'li_4',
            productId: 'prod_seed_3',
            productName: 'عصا سحرية معدنية بتفتح في ثانية',
            colorVariantId: 'cv_3a',
            colorName: 'ذهبي',
            colorHex: '#f59e0b',
            quantity: 1,
            unitPrice: 290,
            lineTotal: 290,
          },
        ],
        itemsSubtotal: 530,
        shippingFee: 75,
        unitType: 'قطعة',
        unitsCount: 3,
        piecesPerUnit: 1,
        totalPieces: 3,
        issue: '2× صندوق مقلب العنكبوت الخشبي + 1× عصا سحرية معدنية (ذهبي)',
        cost: 605,
        deposit: 605,
        paymentMethod: 'فودافون كاش',
        depositPosted: true,
        status: 'لسه بيجهز',
        technician: 'تجهيز وتغليف المحل',
        deliveryDate: inTwoDays,
        postedToIncome: false,
        stockDeducted: true,
        stockRestored: false,
        notes: 'تم تحويل المبلغ بالكامل فودافون كاش — جاهز للتسليم للمندوب',
        date: today,
        createdAt: Date.now() - 200000,
      },
      {
        id: 'tkt_seed_3',
        ticketNumber: 'MM-1003',
        customerName: 'أحمد سامي عبد الله',
        customerPhone: '01234567890',
        shippingAddress: 'استلام من المحل',
        clientCategory: 'من المحل مباشرة',
        deviceType: 'ألعاب سحرية',
        model: '1× مجموعة أكواب وكرات الإخفاء + 1× كوتشينة سحرية بايسيكل (أسود ملكي)',
        fabricType: 'بدون شحن',
        accessories: 'تجربة الخدعة داخل المحل',
        items: [
          {
            id: 'li_5',
            productId: 'prod_seed_5',
            productName: 'مجموعة أكواب وكرات الإخفاء الكلاسيكية',
            quantity: 1,
            unitPrice: 210,
            lineTotal: 210,
          },
          {
            id: 'li_6',
            productId: 'prod_seed_1',
            productName: 'كوتشينة سحرية بايسيكل (Bicycle)',
            colorVariantId: 'cv_1c',
            colorName: 'أسود ملكي',
            colorHex: '#1e293b',
            quantity: 1,
            unitPrice: 220,
            lineTotal: 220,
          },
        ],
        itemsSubtotal: 430,
        shippingFee: 0,
        unitType: 'قطعة',
        unitsCount: 2,
        piecesPerUnit: 1,
        totalPieces: 2,
        issue: '1× مجموعة أكواب وكرات الإخفاء + 1× كوتشينة سحرية بايسيكل (أسود ملكي)',
        cost: 430,
        deposit: 430,
        paymentMethod: 'نقدي',
        depositPosted: true,
        status: 'تم التسليم',
        technician: 'مصطفى',
        deliveryDate: today,
        postedToIncome: true,
        stockDeducted: true,
        stockRestored: false,
        notes: 'استلم ودفع نقدي في المحل',
        date: today,
        createdAt: Date.now() - 300000,
      },
    ],
    tasks: [
      {
        id: 'tsk_seed_1',
        order: 1,
        sourceType: 'ticket',
        ticketId: 'tkt_seed_2',
        ticketNumber: 'MM-1002',
        customerName: 'يوسف طارق حسن',
        customerPhone: '01198765432',
        deviceInfo: 'صندوق مقلب + عصا سحرية ذهبي',
        title: 'تغليف وتجهيز طلب MM-1002 لشركة الشحن',
        nextSteps: 'اختبار سوستة العصا الذهبي وتغليف الصندوق بكرتون مقوى',
        checklist: [
          { id: 'chk_1', text: 'فحص العصا السحرية الذهبية', done: true },
          { id: 'chk_2', text: 'تغليف صندوقين مقلب العنكبوت', done: false },
          { id: 'chk_3', text: 'طباعة بوليصة الشحن وتسليمها للمندوب', done: false },
        ],
        priority: 'عاجل',
        scheduledDate: today,
        scheduledTime: '17:00',
        status: 'قيد التنفيذ',
        createdAt: Date.now() - 100000,
      },
      {
        id: 'tsk_seed_2',
        order: 2,
        sourceType: 'custom',
        title: 'طلب شحنة جديدة من أكواب وكرات الإخفاء (المخزون ناقص)',
        nextSteps: 'التواصل مع المورد لطلب 20 طقم جديد قبل نفاد الكمية',
        checklist: [],
        priority: 'متوسط',
        scheduledDate: today,
        scheduledTime: '20:00',
        status: 'في القائمة',
        createdAt: Date.now() - 200000,
      },
    ],
    reminders: [
      {
        id: 'rem_seed_1',
        title: 'متابعة تسليم شحنة MM-1001 مع شركة بوسطة',
        notes: 'التأكد من تحصيل باقي المبلغ 400 ج.م من العميل كريم محمد',
        date: today,
        time: '18:00',
        repeat: 'once',
        priority: 'عاجل',
        clientName: 'كريم محمد سعيد',
        clientPhone: '01012345678',
        orderNumber: 'MM-1001',
        done: false,
        createdAt: Date.now() - 150000,
      },
      {
        id: 'rem_seed_2',
        title: 'تقفيل حسابات اليوم وأخذ نسخة احتياطية',
        notes: 'مراجعة تحويلات انستاباي وفودافون كاش ومخزون الألعاب السحرية',
        date: today,
        time: '22:00',
        repeat: 'daily',
        priority: 'عادي',
        done: false,
        createdAt: Date.now() - 250000,
      },
    ],
    whatsappMessages: [
      {
        id: 'wa_seed_1',
        contactPhone: '01012345678',
        contactName: 'كريم محمد سعيد',
        direction: 'outgoing',
        text: 'أهلاً بحضرتك من محل مصطفى ماجك! تم شحن طلبك رقم MM-1001 (2 كوتشينة أحمر + إبهام مضيء أحمر). المدفوع انستاباي 200 ج.م والمتبقي عند الاستلام 400 ج.م.',
        orderNumber: 'MM-1001',
        createdAt: Date.now() - 3600000,
      },
      {
        id: 'wa_seed_2',
        contactPhone: '01198765432',
        contactName: 'يوسف طارق حسن',
        direction: 'outgoing',
        text: 'تم استلام تحويلك فودافون كاش 605 ج.م بالكامل بنجاح! جاري تجهيز وتغليف طلبك MM-1002 من مصطفى ماجك.',
        orderNumber: 'MM-1002',
        createdAt: Date.now() - 7200000,
      },
    ],
    warehouses: [
      {
        id: 'wh_seed_1',
        name: 'شركة بوسطة للشحن',
        role: 'شركة شحن',
        phone: '01022334455',
        location: 'وسط البلد — القاهرة',
        openingBalance: 0,
        notes: 'تحصيل مبالغ الشحن وتحويلها أسبوعياً انستاباي',
        createdAt: Date.now() - 250000,
      },
      {
        id: 'wh_seed_2',
        name: 'مستورد النيل للألعاب السحرية',
        role: 'مورد ألعاب سحرية',
        phone: '01055667788',
        location: 'الموسكي — القاهرة',
        openingBalance: 0,
        notes: 'توريد كوتشينة بايسيكل وأدوات المسرح والمقالب',
        createdAt: Date.now() - 200000,
      },
    ],
    warehouseTxs: [
      {
        id: 'wtx_seed_1',
        warehouseId: 'wh_seed_2',
        type: 'taken_from',
        itemName: 'دفعة كوتشينة بايسيكل وألعاب خفة يد',
        quantity: 1,
        unitPrice: 6800,
        total: 6800,
        date: today,
        notes: 'استلام بضاعة للمحل',
        createdAt: Date.now() - 250000,
      },
      {
        id: 'wtx_seed_2',
        warehouseId: 'wh_seed_2',
        type: 'paid_to',
        itemName: 'دفعة سداد للمورد',
        quantity: 1,
        unitPrice: 4000,
        total: 4000,
        date: today,
        notes: 'تحويل انستاباي',
        createdAt: Date.now() - 200000,
      },
    ],
    customers: [
      {
        id: 'cust_seed_1',
        name: 'كريم محمد سعيد',
        phone: '01012345678',
        address: 'المعادي — القاهرة',
        notes: 'يفضل الشحن عبر بوسطة',
        date: today,
        createdAt: Date.now() - 100000,
      },
      {
        id: 'cust_seed_2',
        name: 'يوسف طارق حسن',
        phone: '01198765432',
        address: 'سموحة — الإسكندرية',
        notes: 'دفع كامل فودافون كاش',
        date: today,
        createdAt: Date.now() - 200000,
      },
    ],
    income: [
      {
        id: 'inc_seed_1',
        description: 'تحصيل تذكرة MM-1003 — أحمد سامي عبد الله',
        amount: 430,
        date: today,
        paymentMethod: 'نقدي',
        createdAt: Date.now() - 100000,
      },
      {
        id: 'inc_seed_2',
        description: 'تحويل انستاباي تذكرة MM-1001 — كريم محمد سعيد',
        amount: 200,
        date: today,
        paymentMethod: 'انستاباي',
        createdAt: Date.now() - 200000,
      },
      {
        id: 'inc_seed_3',
        description: 'تحويل فودافون كاش تذكرة MM-1002 — يوسف طارق حسن',
        amount: 605,
        date: today,
        paymentMethod: 'فودافون كاش',
        createdAt: Date.now() - 300000,
      },
    ],
    expenses: [
      {
        id: 'exp_seed_1',
        description: 'كراتين وبابلز تغليف للشحنات',
        amount: 320,
        date: today,
        category: 'مصاريف شحن وتغليف',
        createdAt: Date.now() - 100000,
      },
      {
        id: 'exp_seed_2',
        description: 'إعلان ممول لفيديو خدعة الكوتشينة',
        amount: 450,
        date: today,
        category: 'إعلانات وتسويق',
        createdAt: Date.now() - 200000,
      },
    ],
    advances: [
      {
        id: 'adv_seed_1',
        personName: 'محمود (مسؤول التغليف)',
        amount: 300,
        date: today,
        status: 'معلقة',
        notes: 'تُخصم نهاية الأسبوع',
        createdAt: Date.now() - 100000,
      },
    ],
    inventory: [
      {
        id: 'inv_seed_1',
        cells: {
          category: 'خدع كوتشينة',
          itemName: 'كوتشينة سحرية بايسيكل',
          qty: '31',
          unit: 'كوتشينة',
          condition: 'أحمر 14 · أزرق 11 · أسود 6',
          location: 'فاترينة الكاشير - رف 1',
          notes: 'الأكثر مبيعاً',
        },
        styles: {
          category: { color: '#f59e0b', bold: true },
        },
        date: today,
        createdAt: Date.now() - 100000,
      },
      {
        id: 'inv_seed_2',
        cells: {
          category: 'خفة يد',
          itemName: 'الإبهام السحري المضيء LED',
          qty: '24',
          unit: 'طقم',
          condition: 'أحمر 9 · أخضر 7 · أزرق 5 · بنفسجي 3',
          location: 'درج الألعاب الصغيرة B',
          notes: 'مختبر البطارية',
        },
        styles: {
          category: { color: '#10b981', bold: true },
        },
        date: today,
        createdAt: Date.now() - 200000,
      },
      {
        id: 'inv_seed_3',
        cells: {
          category: 'ألعاب سحرية',
          itemName: 'مجموعة أكواب وكرات الإخفاء',
          qty: '3',
          unit: 'مجموعة',
          condition: 'نحاسي / أحمر',
          location: 'رف المسرح A2',
          notes: 'يحتاج إعادة طلب قريباً',
        },
        styles: {
          qty: { color: '#f43f5e', bold: true },
        },
        date: today,
        createdAt: Date.now() - 300000,
      },
    ],
    settings: {
      appName: 'مصطفى ماجك',
      appSubtitle: 'محل الألعاب السحرية والخدع والمقالب',
      customLogo: '',
      theme: 'amber',
      mouseEffect: 'stars',
      dashboardStyle: 'classic',
      taskSortMode: 'manual',
      animationsEnabled: true,
      printWatermark: true,
      autoDailyBackup: true,
      lastAutoBackupDate: '',
      pinCode: '',
      shopPhone: '01000000000',
      shopAddress: 'محل مصطفى ماجك — للألعاب السحرية والخدع والمقالب',
      inventoryColumns: DEFAULT_INVENTORY_COLUMNS,
      inventorySheets: [
        {
          id: 'sheet_main',
          name: 'جرد محل مصطفى ماجك',
          columns: DEFAULT_INVENTORY_COLUMNS,
          rows: [],
        },
      ],
      activeInventorySheetId: 'sheet_main',
      scratchCells: [
        {
          id: 'sc_1',
          text: 'تنبيه مخزون: إعادة طلب أكواب وكرات الإخفاء (متبقي 3 فقط)',
          color: '#fbbf24',
          bg: '#2b2416',
          bold: true,
        },
        {
          id: 'sc_2',
          text: 'مراجعة تحصيل شركة بوسطة يوم الخميس القادم',
          color: '#34d399',
          bg: '#0d231e',
          bold: false,
        },
      ],
    },
  };
}

export function createEmptyDB(preserveSettings?: ElgeniusDB['settings']): ElgeniusDB {
  const def = createDefaultDB();
  return {
    tickets: [],
    tasks: [],
    reminders: [],
    whatsappMessages: [],
    warehouses: [],
    warehouseTxs: [],
    customers: [],
    parts: [],
    income: [],
    expenses: [],
    advances: [],
    inventory: [],
    settings: preserveSettings || def.settings,
  };
}

export function loadDB(): ElgeniusDB {
  try {
    const raw = localStorage.getItem(DB_STORAGE_KEY);
    if (!raw) {
      const initial = createDefaultDB();
      initial.settings.inventorySheets = [
        {
          id: 'sheet_main',
          name: 'جرد محل مصطفى ماجك',
          columns: initial.settings.inventoryColumns,
          rows: initial.inventory,
        },
      ];
      localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(initial));
      return initial;
    }
    const parsed = JSON.parse(raw) as Partial<ElgeniusDB>;
    const defaults = createDefaultDB();
    const invRows = Array.isArray(parsed.inventory) ? parsed.inventory : [];
    const invCols =
      Array.isArray(parsed.settings?.inventoryColumns) &&
      parsed.settings.inventoryColumns.length > 0
        ? parsed.settings.inventoryColumns
        : defaults.settings.inventoryColumns;
    const sheets =
      Array.isArray(parsed.settings?.inventorySheets) &&
      parsed.settings.inventorySheets.length > 0
        ? parsed.settings.inventorySheets
        : [
            {
              id: 'sheet_main',
              name: 'جرد محل مصطفى ماجك',
              columns: invCols,
              rows: invRows,
            },
          ];
    const activeSheetId =
      typeof parsed.settings?.activeInventorySheetId === 'string' &&
      sheets.some((s) => s.id === parsed.settings?.activeInventorySheetId)
        ? parsed.settings.activeInventorySheetId
        : sheets[0].id;

    return {
      tickets: Array.isArray(parsed.tickets) ? parsed.tickets : [],
      tasks: Array.isArray(parsed.tasks) ? parsed.tasks : [],
      reminders: Array.isArray(parsed.reminders) ? parsed.reminders : [],
      whatsappMessages: Array.isArray(parsed.whatsappMessages)
        ? parsed.whatsappMessages
        : [],
      warehouses: Array.isArray(parsed.warehouses) ? parsed.warehouses : [],
      warehouseTxs: Array.isArray(parsed.warehouseTxs) ? parsed.warehouseTxs : [],
      customers: Array.isArray(parsed.customers) ? parsed.customers : [],
      parts: Array.isArray(parsed.parts) ? parsed.parts : [],
      income: Array.isArray(parsed.income) ? parsed.income : [],
      expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
      advances: Array.isArray(parsed.advances) ? parsed.advances : [],
      inventory: invRows,
      settings: {
        ...defaults.settings,
        ...(parsed.settings || {}),
        inventoryColumns: invCols,
        inventorySheets: sheets,
        activeInventorySheetId: activeSheetId,
        scratchCells: Array.isArray(parsed.settings?.scratchCells)
          ? parsed.settings.scratchCells
          : [],
      },
    };
  } catch {
    return createDefaultDB();
  }
}

export function saveDB(db: ElgeniusDB): void {
  try {
    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(db));
  } catch {
    // Storage quota exceeded or private browsing fallback
  }
}

export function loadDailySnapshots(): DailySnapshot[] {
  try {
    const raw = localStorage.getItem(DAILY_SNAPSHOTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveDailySnapshot(db: ElgeniusDB): DailySnapshot[] {
  const today = todayISO();
  const incomeTotal = db.income.reduce((s, r) => s + (Number(r.amount) || 0), 0);
  const payloadJson = JSON.stringify(
    {
      ...db,
      _meta: {
        app: db.settings.appName || 'مصطفى ماجك',
        version: '3.0',
        exportedAt: new Date().toISOString(),
      },
    },
    null,
    2
  );
  const nextSnap: DailySnapshot = {
    id: `snap_${today}`,
    date: today,
    savedAt: new Date().toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' }),
    ordersCount: db.tickets.length,
    incomeTotal,
    payloadJson,
  };
  const current = loadDailySnapshots().filter((s) => s.date !== today);
  const updated = [nextSnap, ...current].slice(0, 7);
  try {
    localStorage.setItem(DAILY_SNAPSHOTS_KEY, JSON.stringify(updated));
  } catch {
    try {
      localStorage.setItem(DAILY_SNAPSHOTS_KEY, JSON.stringify(updated.slice(0, 2)));
    } catch {
      // ignore
    }
  }
  return updated;
}
