import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Building2,
  ExternalLink,
  MessageCircle,
  Monitor,
  Package,
  Phone,
  Search,
  Send,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import type {
  Ticket,
  Warehouse,
  WarehouseTx,
  WhatsAppMessage,
} from '../types/elgenius';
import { formatMoney, formatWhatsAppPhone, uid } from '../utils/storage';

interface WhatsAppViewProps {
  tickets: Ticket[];
  warehouses: Warehouse[];
  warehouseTxs: WarehouseTx[];
  messages: WhatsAppMessage[];
  appName: string;
  initialTarget?: { name: string; phone: string; draft?: string } | null;
  onSaveMessages: (messages: WhatsAppMessage[]) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

interface UnifiedContact {
  phoneKey: string;
  rawPhone: string;
  name: string;
  source: 'طلب' | 'مورد/شحن' | 'يدوي';
  roleLabel: string;
  activeOrder?: Ticket;
  remainingBalance: number;
}

declare global {
  interface Window {
    desktopBridge?: {
      openWhatsAppWindow?: (url?: string) => Promise<{ ok: boolean }>;
      getLicenseStatus?: () => Promise<{
        locked: boolean;
        transferLocked?: boolean;
        licensed: boolean;
        machineId: string;
      }>;
      enableTransferLock?: (pin: string) => Promise<{
        ok: boolean;
        machineId?: string;
        message: string;
      }>;
      disableTransferLock?: (pin: string) => Promise<{
        ok: boolean;
        machineId?: string;
        message: string;
      }>;
    };
  }
}

export function WhatsAppView({
  tickets,
  warehouses,
  warehouseTxs,
  messages,
  appName,
  initialTarget,
  onSaveMessages,
  onNotify,
}: WhatsAppViewProps) {
  const [search, setSearch] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'orders' | 'accounts' | 'balance'>('all');
  const [selectedPhoneKey, setSelectedPhoneKey] = useState<string>('');
  const [draftText, setDraftText] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [showManualAdd, setShowManualAdd] = useState(false);

  const isDesktopApp =
    typeof window !== 'undefined' &&
    (window.location.protocol === 'app:' || Boolean(window.desktopBridge?.openWhatsAppWindow));

  const contacts = useMemo<UnifiedContact[]>(() => {
    const map = new Map<string, UnifiedContact>();

    // From Garment Orders
    for (const t of tickets) {
      const normalized = formatWhatsAppPhone(t.customerPhone);
      if (!normalized) continue;
      const total = Number(t.cost) || 0;
      const dep = Number(t.deposit) || 0;
      const remaining = !t.rejected && !t.postedToIncome ? Math.max(0, total - dep) : 0;

      const existing = map.get(normalized);
      if (existing) {
        existing.remainingBalance += remaining;
        if (!existing.activeOrder || t.createdAt > existing.activeOrder.createdAt) {
          existing.activeOrder = t;
        }
      } else {
        map.set(normalized, {
          phoneKey: normalized,
          rawPhone: t.customerPhone,
          name: t.customerName,
          source: 'طلب',
          roleLabel: t.clientCategory || 'عميل أونلاين',
          activeOrder: t,
          remainingBalance: remaining,
        });
      }
    }

    // From Wholesale Offices & Bale Accounts
    for (const w of warehouses) {
      const normalized = formatWhatsAppPhone(w.phone);
      if (!normalized) continue;
      let net = Number(w.openingBalance) || 0;
      for (const tx of warehouseTxs) {
        if (tx.warehouseId !== w.id) continue;
        const val = Number(tx.total) || 0;
        if (tx.type === 'taken_from') net += val;
        else if (tx.type === 'paid_to') net -= val;
        else if (tx.type === 'given_to') net -= val;
        else if (tx.type === 'received_from') net += val;
      }
      // If net < 0 => they owe us |net|
      const theyOwe = net < 0 ? Math.abs(net) : 0;
      const existing = map.get(normalized);
      if (existing) {
        existing.roleLabel = w.role || existing.roleLabel;
        if (theyOwe > existing.remainingBalance) {
          existing.remainingBalance = theyOwe;
        }
      } else {
        map.set(normalized, {
          phoneKey: normalized,
          rawPhone: w.phone,
          name: w.name,
          source: 'مورد/شحن',
          roleLabel: w.role || 'مورد ألعاب سحرية',
          remainingBalance: theyOwe,
        });
      }
    }

    // From stored WhatsApp log (manual contacts)
    for (const msg of messages) {
      const normalized = formatWhatsAppPhone(msg.contactPhone);
      if (!normalized || map.has(normalized)) continue;
      map.set(normalized, {
        phoneKey: normalized,
        rawPhone: msg.contactPhone,
        name: msg.contactName || msg.contactPhone,
        source: 'يدوي',
        roleLabel: 'جهة اتصال محفوظة',
        remainingBalance: 0,
      });
    }

    return Array.from(map.values());
  }, [tickets, warehouses, warehouseTxs, messages]);

  useEffect(() => {
    if (initialTarget?.phone) {
      const normalized = formatWhatsAppPhone(initialTarget.phone);
      if (normalized) {
        setSelectedPhoneKey(normalized);
        if (initialTarget.draft) setDraftText(initialTarget.draft);
        return;
      }
    }
    if (!selectedPhoneKey && contacts.length > 0) {
      setSelectedPhoneKey(contacts[0].phoneKey);
    }
  }, [initialTarget, contacts, selectedPhoneKey]);

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (filterType === 'orders' && c.source !== 'طلب') return false;
      if (filterType === 'accounts' && c.source !== 'مورد/شحن') return false;
      if (filterType === 'balance' && c.remainingBalance <= 0) return false;
      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.rawPhone.toLowerCase().includes(q) ||
        c.roleLabel.toLowerCase().includes(q) ||
        (c.activeOrder?.ticketNumber || '').toLowerCase().includes(q)
      );
    });
  }, [contacts, search, filterType]);

  const activeContact = useMemo(
    () =>
      contacts.find((c) => c.phoneKey === selectedPhoneKey) ||
      filteredContacts[0] ||
      null,
    [contacts, filteredContacts, selectedPhoneKey]
  );

  const activeThread = useMemo(() => {
    if (!activeContact) return [];
    return messages
      .filter((m) => formatWhatsAppPhone(m.contactPhone) === activeContact.phoneKey)
      .sort((a, b) => a.createdAt - b.createdAt);
  }, [messages, activeContact]);

  const buildTemplates = (c: UnifiedContact) => {
    const ord = c.activeOrder;
    const brand = appName || 'مصطفى ماجك';
    return [
      {
        label: 'الطلب جاهز وفي طريقه إليك',
        text: ord
          ? `أهلاً ${c.name} ✨\nمن ${brand}: طلبك رقم ${ord.ticketNumber} (${ord.model || ord.deviceType}) جاهز وتم تسليمه لشركة الشحن${ord.fabricType ? ` (${ord.fabricType})` : ''}.\nمصاريف الشحن: ${formatMoney(ord.shippingFee || 0)} · الإجمالي: ${formatMoney(ord.cost)}\nالباقي عند الاستلام: ${formatMoney(Math.max(0, ord.cost - (ord.deposit || 0)))}.`
          : `أهلاً ${c.name} ✨\nنبلغكم من ${brand} بأن طلبكم جاهز للشحن والتوصيل. يسعدنا تأكيد العنوان وموعد الاستلام.`,
      },
      {
        label: 'تأكيد استلام التحويل',
        text: ord
          ? `تحياتنا ${c.name} ✅\nتم تأكيد استلام مبلغ ${formatMoney(ord.deposit || 0)}${ord.paymentMethod && ord.paymentMethod !== 'لم يدفع بعد' ? ` عبر ${ord.paymentMethod}` : ''} لطلبك رقم ${ord.ticketNumber}.\nالباقي عند الاستلام: ${formatMoney(Math.max(0, ord.cost - (ord.deposit || 0)))}.\nشكراً لاختيارك ${brand}! 🎩`
          : `تحياتنا ${c.name} ✅\nتم تأكيد استلام التحويل وجارٍ تجهيز طلبك في ${brand}.`,
      },
      {
        label: 'تحديث حالة الطلب',
        text: ord
          ? `أهلاً ${c.name} 🎩\nتحديث على طلبك رقم ${ord.ticketNumber} من ${brand}: حالة الطلب الآن «${ord.status}».${ord.deliveryDate ? `\nموعد التسليم المتوقع: ${ord.deliveryDate}.` : ''}`
          : `أهلاً ${c.name} 🎩\nطلبك قيد التجهيز في ${brand} حالياً وسنبلغك فور خروجه للشحن.`,
      },
      {
        label: 'تذكير بالمتبقي / المرتجع',
        text: ord?.rejected
          ? `أهلاً ${c.name} 🤝\nنبلغكم من ${brand} بعودة شحنة الطلب رقم ${ord.ticketNumber} كمرتجع${ord.rejectedReason ? ` (${ord.rejectedReason})` : ''}. لو تحب إعادة شحنها ابعتلنا العنوان والميعاد المناسب.`
          : `تحياتنا ${c.name} 🤝\nتذكير ودي من ${brand} بأن المبلغ المتبقي حالياً هو ${formatMoney(c.remainingBalance)}.\nيمكنك التحويل عبر انستاباي أو فودافون كاش أو الدفع عند الاستلام، وشكراً لتعاملك معنا.`,
      },
    ];
  };

  const handleLogAndPrepare = (textToSend: string) => {
    if (!activeContact || !textToSend.trim()) {
      onNotify('error', 'يرجى كتابة نص الرسالة أولاً');
      return;
    }
    const newMsg: WhatsAppMessage = {
      id: uid('wa'),
      contactPhone: activeContact.rawPhone,
      contactName: activeContact.name,
      direction: 'outgoing',
      text: textToSend.trim(),
      orderNumber: activeContact.activeOrder?.ticketNumber,
      createdAt: Date.now(),
    };
    onSaveMessages([...messages, newMsg]);
    setDraftText('');
    onNotify('success', 'تم حفظ الرسالة في السجل — اضغط زر واتساب للإرسال المباشر');
  };

  const handleSubmitChat = (e: FormEvent) => {
    e.preventDefault();
    handleLogAndPrepare(draftText);
  };

  const handleAddManualContact = (e: FormEvent) => {
    e.preventDefault();
    const normalized = formatWhatsAppPhone(manualPhone);
    if (!normalized || normalized.length < 10) {
      onNotify('error', 'أدخل رقم هاتف صحيح يبدأ بـ 01 أو كود الدولة');
      return;
    }
    const name = manualName.trim() || manualPhone.trim();
    const firstNote: WhatsAppMessage = {
      id: uid('wa'),
      contactPhone: manualPhone.trim(),
      contactName: name,
      direction: 'note',
      text: `تمت إضافة رقم ${name} للتواصل المباشر عبر واتساب`,
      createdAt: Date.now(),
    };
    onSaveMessages([...messages, firstNote]);
    setSelectedPhoneKey(normalized);
    setManualName('');
    setManualPhone('');
    setShowManualAdd(false);
    onNotify('success', `تم فتح محادثة لـ "${name}"`);
  };

  const handleClearThread = () => {
    if (!activeContact) return;
    onSaveMessages(
      messages.filter(
        (m) => formatWhatsAppPhone(m.contactPhone) !== activeContact.phoneKey
      )
    );
    onNotify('success', 'تم مسح سجل الرسائل المحفوظ لهذه الجهة');
  };

  const handleOpenWhatsAppDesktop = async (url?: string) => {
    if (window.desktopBridge?.openWhatsAppWindow) {
      await window.desktopBridge.openWhatsAppWindow(url);
      onNotify('success', 'تم فتح نافذة واتساب ويب داخل البرنامج');
    } else {
      onNotify('error', 'نافذة واتساب المدمجة متاحة في نسخة برنامج الكمبيوتر — يمكنك استخدام زر الإرسال المباشر الآن');
    }
  };

  const buildWaUrl = (contact: UnifiedContact, text?: string) => {
    const base = `https://wa.me/${contact.phoneKey}`;
    if (text && text.trim()) {
      return `${base}?text=${encodeURIComponent(text.trim())}`;
    }
    return base;
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold flex items-center gap-2">
            <MessageCircle className="w-6 h-6 text-emerald-400" />
            <span>واتساب العملاء والشحن</span>
          </h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            تواصل فوري مع عملاء الألعاب السحرية وشركات الشحن مع قوالب تأكيد التحويل (انستاباي / فودافون كاش) وسجل رسائل محفوظ
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowManualAdd((v) => !v)}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs sm:text-sm font-bold border hover:bg-white/10 cursor-pointer"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-panel-alt)',
            }}
          >
            <UserPlus className="w-4 h-4 text-emerald-400" />
            <span>إضافة رقم عميل سريع</span>
          </button>

          {isDesktopApp ? (
            <button
              type="button"
              onClick={() => handleOpenWhatsAppDesktop('https://web.whatsapp.com')}
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 cursor-pointer"
            >
              <Monitor className="w-4 h-4" />
              <span>فتح WhatsApp Web داخل البرنامج</span>
            </button>
          ) : (
            <a
              href="https://web.whatsapp.com"
              target="_blank"
              rel="noreferrer"
              className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs sm:text-sm font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300"
            >
              <ExternalLink className="w-4 h-4" />
              <span>فتح واتساب ويب</span>
            </a>
          )}
        </div>
      </div>

      {showManualAdd && (
        <form
          onSubmit={handleAddManualContact}
          className="rounded-xl border p-4 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end animate-[elgeniusFadeUp_0.2s_ease-out]"
          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--primary)' }}
        >
          <div className="sm:col-span-4">
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
              اسم العميل / شركة الشحن
            </label>
            <input
              type="text"
              value={manualName}
              onChange={(e) => setManualName(e.target.value)}
              placeholder="مثال: أحمد علي - مدينة نصر"
              className="w-full px-3 py-2 rounded-lg border text-sm"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            />
          </div>
          <div className="sm:col-span-4">
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
              رقم الهاتف / الواتساب *
            </label>
            <input
              type="tel"
              required
              value={manualPhone}
              onChange={(e) => setManualPhone(e.target.value)}
              placeholder="010xxxxxxxx"
              className="w-full px-3 py-2 rounded-lg border text-sm font-mono-num"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            />
          </div>
          <div className="sm:col-span-4 flex gap-2">
            <button
              type="submit"
              className="flex-1 py-2 px-4 rounded-lg text-sm font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 cursor-pointer"
            >
              بدء محادثة
            </button>
            <button
              type="button"
              onClick={() => setShowManualAdd(false)}
              className="py-2 px-3 rounded-lg text-xs border hover:bg-white/5 cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              إلغاء
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Contacts Directory */}
        <aside
          className="lg:col-span-4 rounded-2xl border p-4 space-y-3"
          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="relative">
            <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث بالاسم، الرقم، رقم الطلبية..."
              className="w-full pr-9 pl-3 py-2 rounded-lg border text-xs sm:text-sm"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            />
          </div>

          <div className="grid grid-cols-4 gap-1 text-[11px] font-bold">
            {(
              [
                { id: 'all', label: 'الكل' },
                { id: 'orders', label: 'العملاء' },
                { id: 'accounts', label: 'الشحن' },
                { id: 'balance', label: 'له باقي' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilterType(f.id)}
                className={`py-1.5 rounded-lg cursor-pointer ${
                  filterType === f.id ? 'text-slate-950' : 'hover:bg-white/5'
                }`}
                style={
                  filterType === f.id
                    ? { backgroundColor: '#10b981' }
                    : { color: 'var(--text-muted)' }
                }
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="space-y-2 max-h-[540px] overflow-y-auto pr-0.5">
            {filteredContacts.length === 0 ? (
              <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                لا توجد جهات اتصال مطابقة.
              </div>
            ) : (
              filteredContacts.map((c) => {
                const isSelected = activeContact?.phoneKey === c.phoneKey;
                return (
                  <button
                    key={c.phoneKey}
                    type="button"
                    onClick={() => setSelectedPhoneKey(c.phoneKey)}
                    className={`w-full text-right rounded-xl border p-3 transition-all cursor-pointer ${
                      isSelected ? 'ring-2 ring-emerald-400' : 'hover:bg-white/5'
                    }`}
                    style={{
                      backgroundColor: isSelected ? 'var(--bg-panel-alt)' : 'var(--bg-input)',
                      borderColor: isSelected ? '#10b981' : 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="font-bold text-sm">{c.name}</div>
                        <div className="text-[11px] font-mono-num mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {c.rawPhone}
                        </div>
                      </div>
                      <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold">
                        {c.roleLabel}
                      </span>
                    </div>
                    {(c.activeOrder || c.remainingBalance > 0) && (
                      <div className="flex items-center justify-between text-[11px] mt-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                        <span className="text-cyan-400 font-mono-num">
                          {c.activeOrder ? `${c.activeOrder.ticketNumber} (${c.activeOrder.status})` : 'حساب جاري'}
                        </span>
                        {c.remainingBalance > 0 && (
                          <span className="font-bold text-amber-400 tabular-nums">
                            باقي: {formatMoney(c.remainingBalance)}
                          </span>
                        )}
                      </div>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </aside>

        {/* Active Chat / Quick Templates Workspace */}
        <div
          className="lg:col-span-8 rounded-2xl border overflow-hidden flex flex-col min-h-[580px]"
          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
        >
          {!activeContact ? (
            <div className="flex-1 flex flex-col items-center justify-center p-10 text-center space-y-3">
              <MessageCircle className="w-12 h-12 text-emerald-400 opacity-50" />
              <h3 className="text-lg font-bold">اختر عميلاً أو شركة شحن للتواصل</h3>
              <p className="text-xs max-w-md" style={{ color: 'var(--text-muted)' }}>
                تظهر هنا تلقائياً أرقام العملاء المسجلة في تذاكر الطلبات وشركات الشحن لإرسال تأكيدات التحويل والتتبع بضغطة واحدة.
              </p>
            </div>
          ) : (
            <>
              {/* Contact Top Header */}
              <div
                className="p-4 border-b flex flex-wrap items-center justify-between gap-3"
                style={{
                  backgroundColor: 'var(--bg-panel-alt)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-base sm:text-lg font-extrabold">{activeContact.name}</h2>
                    <span className="text-xs px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-300 font-bold">
                      {activeContact.roleLabel}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs" style={{ color: 'var(--text-muted)' }}>
                    <span className="flex items-center gap-1 font-mono-num">
                      <Phone className="w-3.5 h-3.5 text-emerald-400" />
                      {activeContact.rawPhone}
                    </span>
                    {activeContact.activeOrder && (
                      <span className="flex items-center gap-1 text-cyan-400">
                        <Package className="w-3.5 h-3.5" />
                        {activeContact.activeOrder.ticketNumber} · {activeContact.activeOrder.model}
                      </span>
                    )}
                    {activeContact.remainingBalance > 0 && (
                      <span className="flex items-center gap-1 text-amber-400 font-bold">
                        <Building2 className="w-3.5 h-3.5" />
                        مستحق متبقي: {formatMoney(activeContact.remainingBalance)}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={buildWaUrl(
                      activeContact,
                      draftText || (activeThread[activeThread.length - 1]?.text ?? '')
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>إرسال مباشر على واتساب</span>
                  </a>
                  {isDesktopApp && (
                    <button
                      type="button"
                      onClick={() =>
                        handleOpenWhatsAppDesktop(
                          buildWaUrl(
                            activeContact,
                            draftText || (activeThread[activeThread.length - 1]?.text ?? '')
                          )
                        )
                      }
                      className="flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/15 cursor-pointer"
                    >
                      <Monitor className="w-3.5 h-3.5" />
                      <span>فتح بنافذة البرنامج</span>
                    </button>
                  )}
                  {activeThread.length > 0 && (
                    <button
                      type="button"
                      onClick={handleClearThread}
                      className="p-2 rounded-lg hover:bg-white/10 text-rose-400 cursor-pointer"
                      title="مسح السجل المحلي"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Quick Factory Templates */}
              <div
                className="p-3 border-b space-y-2"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-1.5 text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                  <span>قوالب رسائل جاهزة لمحل مصطفى ماجك (اضغط لتعبئة الرسالة تلقائياً):</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {buildTemplates(activeContact).map((tpl) => (
                    <button
                      key={tpl.label}
                      type="button"
                      onClick={() => setDraftText(tpl.text)}
                      className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold hover:bg-emerald-500/15 hover:border-emerald-400/50 transition-colors cursor-pointer"
                      style={{
                        backgroundColor: 'var(--bg-input)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      {tpl.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Message Log */}
              <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[340px]">
                {activeThread.length === 0 ? (
                  <div className="py-12 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    لا توجد رسائل محفوظة بعد مع {activeContact.name}. اختر قالباً من الأعلى أو اكتب رسالتك واحفظها أو أرسلها عبر واتساب مباشرة.
                  </div>
                ) : (
                  activeThread.map((msg) => (
                    <div
                      key={msg.id}
                      className="rounded-xl border p-3 max-w-[88%] mr-auto space-y-1.5"
                      style={{
                        backgroundColor: 'rgba(16, 185, 129, 0.12)',
                        borderColor: 'rgba(16, 185, 129, 0.35)',
                      }}
                    >
                      <p className="text-xs sm:text-sm whitespace-pre-wrap leading-relaxed">
                        {msg.text}
                      </p>
                      <div className="flex items-center justify-between gap-3 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        <span>
                          {new Date(msg.createdAt).toLocaleString('ar-EG', {
                            month: 'short',
                            day: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })}
                        </span>
                        <a
                          href={buildWaUrl(activeContact, msg.text)}
                          target="_blank"
                          rel="noreferrer"
                          className="text-emerald-400 hover:underline font-bold"
                        >
                          إعادة الإرسال على واتساب ↗
                        </a>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Composer */}
              <form
                onSubmit={handleSubmitChat}
                className="p-3.5 border-t flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-end"
                style={{
                  backgroundColor: 'var(--bg-panel-alt)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <textarea
                  rows={2}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  placeholder={`اكتب رسالة إلى ${activeContact.name}...`}
                  className="flex-1 px-3 py-2 rounded-xl border text-xs sm:text-sm resize-none"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                />
                <div className="flex sm:flex-col gap-2 shrink-0">
                  <button
                    type="submit"
                    className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold border hover:bg-white/10 cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <Send className="w-3.5 h-3.5 text-cyan-400" />
                    <span>حفظ بالسجل</span>
                  </button>
                  <a
                    href={buildWaUrl(activeContact, draftText)}
                    target="_blank"
                    rel="noreferrer"
                    onClick={() => {
                      if (draftText.trim()) handleLogAndPrepare(draftText);
                    }}
                    className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl text-xs font-extrabold text-slate-950 bg-emerald-400 hover:bg-emerald-300"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>إرسال واتساب</span>
                  </a>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
