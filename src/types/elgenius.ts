export type SectionId =
  | 'dashboard'
  | 'orders'
  | 'returns'
  | 'tasks'
  | 'warehouses'
  | 'materials'
  | 'income'
  | 'expenses'
  | 'advances'
  | 'whatsapp'
  | 'inventory'
  | 'settings'
  | 'arcade';

export type ThemeId =
  | 'default'
  | 'crimson'
  | 'emerald'
  | 'violet'
  | 'amber'
  | 'arctic'
  | 'rose'
  | 'cobalt'
  | 'lime'
  | 'obsidian';

export type MouseEffectId =
  | 'smoke'
  | 'fire'
  | 'water'
  | 'lightning'
  | 'stars'
  | 'snow'
  | 'bubbles'
  | 'matrix'
  | 'laser'
  | 'confetti'
  | 'none';

export type DashboardStyleId =
  | 'classic'
  | 'executive'
  | 'production'
  | 'finance'
  | 'compact';

export type TaskSortMode = 'manual' | 'priority' | 'schedule' | 'status';

export type OrderStage =
  | 'لسه بيجهز'
  | 'لسه بيتسلم'
  | 'تم التسليم'
  | 'مرتجع';

export type ClientCategory =
  | 'أونلاين / شحن'
  | 'من المحل مباشرة'
  | 'عميل جملة'
  | 'صانع محتوى / عروض';

export type UnitType = 'قطعة' | 'علبة' | 'مجموعة' | 'دستة' | 'بالة';

// Compatibility alias
export type TicketStatus = OrderStage;

export type TaskSourceType = 'ticket' | 'custom';
export type TaskPriority = 'عاجل' | 'متوسط' | 'عادي';
export type TaskStatus = 'في القائمة' | 'قيد التنفيذ' | 'تمت';

export interface TaskChecklistItem {
  id: string;
  text: string;
  done: boolean;
}

export interface TaskItem {
  id: string;
  order: number;
  sourceType: TaskSourceType;
  ticketId?: string;
  ticketNumber?: string;
  customerName?: string;
  customerPhone?: string;
  deviceInfo?: string;
  title: string;
  nextSteps: string;
  checklist?: TaskChecklistItem[];
  priority: TaskPriority;
  scheduledDate: string;
  scheduledTime?: string;
  status: TaskStatus;
  createdAt: number;
}

export type ReminderRepeat = 'once' | 'daily' | 'weekly';

export interface ReminderItem {
  id: string;
  title: string;
  notes: string;
  date: string;
  time: string;
  repeat: ReminderRepeat;
  priority: 'عاجل' | 'عادي';
  clientName?: string;
  clientPhone?: string;
  orderNumber?: string;
  done: boolean;
  snoozedUntil?: number;
  lastTriggeredDate?: string;
  createdAt: number;
}

export interface WhatsAppMessage {
  id: string;
  contactPhone: string;
  contactName: string;
  direction: 'outgoing' | 'note';
  text: string;
  orderNumber?: string;
  createdAt: number;
}

export type WarehouseTxType =
  | 'taken_from'
  | 'given_to'
  | 'paid_to'
  | 'received_from';

export type AccountRole =
  | 'مورد ألعاب سحرية'
  | 'عميل جملة'
  | 'شركة شحن'
  | 'متجر شريك';

export interface Warehouse {
  id: string;
  name: string;
  role?: AccountRole;
  phone: string;
  location: string;
  openingBalance: number;
  notes: string;
  createdAt: number;
}

export interface WarehouseTx {
  id: string;
  warehouseId: string;
  type: WarehouseTxType;
  itemName: string;
  quantity: number;
  unitPrice: number;
  total: number;
  date: string;
  notes: string;
  createdAt: number;
}

export type PartCategory =
  | 'ألعاب سحرية'
  | 'خدع كوتشينة'
  | 'مقالب'
  | 'خفة يد'
  | 'أدوات مسرح'
  | 'إكسسوارات'
  | 'أخرى';

export type MaterialUnit = 'قطعة' | 'علبة' | 'كوتشينة' | 'طقم' | 'مجموعة' | 'دستة';

export type PaymentMethod =
  | 'انستاباي'
  | 'فودافون كاش'
  | 'نقدي'
  | 'تحويل بنكي';

export type TicketPaymentMethod = PaymentMethod | 'لم يدفع بعد';

export type ExpenseCategory =
  | 'شراء بضاعة وألعاب'
  | 'مصاريف شحن وتغليف'
  | 'إعلانات وتسويق'
  | 'كهرباء وإيجار المحل'
  | 'أجور عمال'
  | 'شحن ونقل'
  | 'أخرى';

export type AdvanceStatus = 'معلقة' | 'مسددة';

export interface ProductColorVariant {
  id: string;
  colorName: string;
  colorHex: string;
  quantity: number;
}

export interface TicketOrderItem {
  id: string;
  productId?: string;
  productName: string;
  colorVariantId?: string;
  colorName?: string;
  colorHex?: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface Ticket {
  id: string;
  ticketNumber: string;
  customerName: string;
  customerPhone: string;
  shippingAddress?: string;
  clientCategory?: ClientCategory;
  deviceType: string; // تصنيف الطلب (ألعاب سحرية / مقالب / كوتشينة)
  model: string; // ملخص المنتجات المختارة
  fabricType?: string; // شركة الشحن (اختياري)
  accessories?: string; // تفاصيل الألوان / الكميات
  items?: TicketOrderItem[]; // بنود المنتجات الفعلية المسحوبة من مخزون المحل
  itemsSubtotal?: number; // إجمالي سعر المنتجات قبل الشحن
  shippingFee?: number; // مصاريف الشحن
  unitType?: UnitType;
  unitsCount?: number;
  piecesPerUnit?: number;
  totalPieces?: number;
  unitPrice?: number;
  issue: string; // وصف ما سيأخذه العميل
  cost: number; // الإجمالي النهائي (المنتجات + الشحن)
  deposit?: number; // المبلغ المدفوع مقدماً أو عند التحويل (ليس عربوناً بل دفعة/سداد)
  paymentMethod?: TicketPaymentMethod; // وسيلة التحويل: انستاباي / فودافون كاش / نقدي...
  depositPosted?: boolean; // هل تم ترحيل المبلغ المدفوع إلى سجل الدخل
  status: OrderStage; // لسه بيجهز / لسه بيتسلم / تم التسليم / مرتجع
  technician?: string; // مسؤول التجهيز / شركة الشحن
  deliveryDate?: string; // موعد التوصيل المتوقع
  warrantyDays?: number;
  postedToIncome?: boolean; // تم ترحيل باقي المبلغ عند التسليم النهائي
  stockDeducted?: boolean; // هل تم خصم البنود من المخزون تلقائياً
  stockRestored?: boolean; // هل تمت إعادة البنود للمخزون عند المرتجع
  rejected?: boolean; // قسم المرتجع من شركة الشحن / الملغي
  rejectedReason?: string;
  rejectedDate?: string;
  returnedToCustomer?: boolean; // تمت تسوية المرتجع واستلام الشحنة
  notes: string;
  date: string;
  createdAt: number;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
  address: string;
  notes: string;
  date: string;
  createdAt: number;
}

export interface Part {
  id: string;
  name: string;
  type: PartCategory;
  unit?: MaterialUnit;
  colorOrSpec?: string;
  hasColors?: boolean;
  colorVariants?: ProductColorVariant[];
  quantity: number;
  alertThreshold: number;
  buyPrice: number;
  sellPrice: number;
  date: string;
  createdAt: number;
}

export interface IncomeRecord {
  id: string;
  description: string;
  amount: number;
  date: string;
  paymentMethod: PaymentMethod;
  createdAt: number;
}

export interface ExpenseRecord {
  id: string;
  description: string;
  amount: number;
  date: string;
  category: ExpenseCategory;
  createdAt: number;
}

export interface AdvanceRecord {
  id: string;
  personName: string;
  amount: number;
  date: string;
  status: AdvanceStatus;
  notes: string;
  createdAt: number;
}

export interface CellStyle {
  color?: string;
  bg?: string;
  bold?: boolean;
  align?: 'right' | 'center' | 'left';
  fontSize?: 'sm' | 'md' | 'lg';
}

export interface InventoryColumn {
  id: string;
  label: string;
  type?: 'text' | 'number';
  isCore?: boolean;
}

export interface InventoryRow {
  id: string;
  cells: Record<string, string>;
  styles: Record<string, CellStyle>;
  date: string;
  createdAt: number;
}

export interface InventorySheet {
  id: string;
  name: string;
  columns: InventoryColumn[];
  rows: InventoryRow[];
}

export interface ScratchCell {
  id: string;
  text: string;
  color?: string;
  bg?: string;
  bold?: boolean;
}

export interface DailySnapshot {
  id: string;
  date: string;
  savedAt: string;
  ordersCount: number;
  incomeTotal: number;
  payloadJson: string;
}

export interface AppSettings {
  appName: string;
  appSubtitle: string;
  customLogo: string;
  theme: ThemeId;
  mouseEffect: MouseEffectId;
  dashboardStyle: DashboardStyleId;
  taskSortMode: TaskSortMode;
  animationsEnabled: boolean;
  printWatermark: boolean;
  autoDailyBackup: boolean;
  lastAutoBackupDate?: string;
  transferLockEnabled?: boolean;
  pinCode: string;
  shopPhone: string;
  shopAddress: string;
  inventoryColumns: InventoryColumn[];
  inventorySheets: InventorySheet[];
  activeInventorySheetId: string;
  scratchCells: ScratchCell[];
}

export interface ElgeniusDB {
  tickets: Ticket[];
  tasks: TaskItem[];
  reminders: ReminderItem[];
  whatsappMessages: WhatsAppMessage[];
  warehouses: Warehouse[];
  warehouseTxs: WarehouseTx[];
  customers: Customer[];
  parts: Part[];
  income: IncomeRecord[];
  expenses: ExpenseRecord[];
  advances: AdvanceRecord[];
  inventory: InventoryRow[];
  settings: AppSettings;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error';
  text: string;
}
