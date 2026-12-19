import { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  MessageCircle,
  Phone,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import type { Ticket } from '../types/elgenius';
import { formatMoney, formatWhatsAppPhone, sortByDateDesc } from '../utils/storage';
import { PrintExportMenu } from './PrintExportMenu';

interface RejectedTicketsViewProps {
  tickets: Ticket[];
  appName: string;
  appSubtitle: string;
  customLogo: string;
  watermark: boolean;
  onRestoreTicket: (ticketId: string) => void;
  onToggleReturned: (ticketId: string) => void;
  onDeleteTicket: (ticket: Ticket) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function RejectedTicketsView({
  tickets,
  appName,
  appSubtitle,
  customLogo,
  watermark,
  onRestoreTicket,
  onToggleReturned,
  onDeleteTicket,
  onNotify,
}: RejectedTicketsViewProps) {
  const [search, setSearch] = useState('');
  const [deliveryFilter, setDeliveryFilter] = useState<'all' | 'in_shop' | 'returned'>('all');

  const rejectedTickets = useMemo(() => {
    const q = search.trim().toLowerCase();
    return sortByDateDesc(tickets.filter((t) => Boolean(t.rejected))).filter((t) => {
      if (deliveryFilter === 'in_shop' && t.returnedToCustomer) return false;
      if (deliveryFilter === 'returned' && !t.returnedToCustomer) return false;
      if (!q) return true;
      return (
        t.ticketNumber.toLowerCase().includes(q) ||
        t.customerName.toLowerCase().includes(q) ||
        (t.customerPhone || '').toLowerCase().includes(q) ||
        t.model.toLowerCase().includes(q) ||
        (t.rejectedReason || '').toLowerCase().includes(q) ||
        t.issue.toLowerCase().includes(q)
      );
    });
  }, [tickets, search, deliveryFilter]);

  const pendingSettlementCount = useMemo(
    () => tickets.filter((t) => t.rejected && !t.returnedToCustomer).length,
    [tickets]
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold flex items-center gap-2">
            <Ban className="w-6 h-6 text-rose-400" />
            <span>قسم المرتجعات (شركات الشحن والملغى)</span>
          </h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            إجمالي المرتجعات: <strong className="tabular-nums text-rose-400">{rejectedTickets.length}</strong> · بانتظار استلام الشحنة / التسوية:{' '}
            <strong className="tabular-nums text-amber-400">{pendingSettlementCount}</strong>
          </p>
        </div>

        <PrintExportMenu
          onNotify={onNotify}
          getPayload={() => ({
            title: 'تقرير مرتجعات الشحن والطلبات الملغاة',
            filenameBase: 'mostafa_magic_returns',
            watermark,
            appName,
            appSubtitle,
            customLogo,
            columns: [
              { key: 'ticketNumber', label: 'رقم التذكرة' },
              { key: 'customerName', label: 'العميل' },
              { key: 'customerPhone', label: 'الهاتف' },
              { key: 'model', label: 'المنتجات' },
              { key: 'rejectedReason', label: 'سبب المرتجع' },
              { key: 'rejectedDate', label: 'التاريخ' },
              { key: 'returnedState', label: 'حالة الاستلام' },
            ],
            rows: rejectedTickets.map((t) => ({
              ticketNumber: t.ticketNumber,
              customerName: t.customerName,
              customerPhone: t.customerPhone || '—',
              model: t.model || t.issue,
              rejectedReason: t.rejectedReason || 'مرتجع شحن',
              rejectedDate: t.rejectedDate || t.date,
              returnedState: t.returnedToCustomer ? 'تم الاستلام' : 'في انتظار العودة',
            })),
            totalsLabel: 'إجمالي التذاكر المرتجعة',
            totalsValue: `${rejectedTickets.length} تذكرة`,
          })}
        />
      </div>

      {/* Filter & Search */}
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
            placeholder="بحث برقم الطلب، المكتب، الهاتف، الموديل، أو سبب المرتجع..."
            className="w-full pr-9 pl-3 py-2 rounded-lg border text-sm focus:outline-none"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
          />
        </div>

        <div className="flex items-center gap-1.5">
          {(
            [
              { id: 'all', label: 'الكل' },
              { id: 'in_shop', label: 'بانتظار التسوية' },
              { id: 'returned', label: 'تمت التسوية' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setDeliveryFilter(f.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                deliveryFilter === f.id ? 'text-slate-950' : 'hover:bg-white/5'
              }`}
              style={
                deliveryFilter === f.id
                  ? { backgroundColor: 'var(--primary)' }
                  : { color: 'var(--text-muted)' }
              }
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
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
                <th className="py-3 px-3 font-semibold">رقم التذكرة</th>
                <th className="py-3 px-3 font-semibold">العميل</th>
                <th className="py-3 px-3 font-semibold">المنتجات والألوان</th>
                <th className="py-3 px-3 font-semibold">سبب المرتجع</th>
                <th className="py-3 px-3 font-semibold">الإجمالي والمدفوع</th>
                <th className="py-3 px-3 font-semibold">الاستلام والمخزون</th>
                <th className="py-3 px-3 font-semibold text-center">إجراءات</th>
              </tr>
            </thead>
            <tbody>
              {rejectedTickets.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-sm" style={{ color: 'var(--text-muted)' }}>
                    لا توجد شحنات مرتجعة أو ملغاة حالياً.
                  </td>
                </tr>
              ) : (
                rejectedTickets.map((t) => {
                  const waText = encodeURIComponent(
                    `أهلاً ${t.customerName}، بخصوص طلبك رقم ${t.ticketNumber} (${t.model || t.issue}) من محل ${appName}: ${t.rejectedReason || 'تم تسجيله كمرتجع'}.`
                  );
                  return (
                    <tr
                      key={t.id}
                      className="border-b last:border-b-0 hover:bg-white/5"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <td className="py-3 px-3 font-mono-num font-bold text-rose-400 whitespace-nowrap">
                        <div>{t.ticketNumber}</div>
                        <div className="text-[11px] font-normal" style={{ color: 'var(--text-muted)' }}>
                          {t.rejectedDate || t.date}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold">{t.customerName}</div>
                        {t.customerPhone && (
                          <div className="flex items-center gap-1 text-xs font-mono-num text-cyan-300/90 mt-0.5">
                            <Phone className="w-3 h-3" />
                            <span>{t.customerPhone}</span>
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-semibold">
                          {t.deviceType} — {t.model}
                        </div>
                        {t.unitsCount && (
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            الكمية: {t.unitsCount} {t.unitType || 'دستة'} ({t.totalPieces || 0} ق)
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 max-w-xs">
                        <div className="font-bold text-rose-400">
                          {t.rejectedReason || 'مرتجع / ملغي'}
                        </div>
                        <div className="text-xs mt-0.5 line-clamp-1" style={{ color: 'var(--text-muted)' }}>
                          {t.issue}
                        </div>
                      </td>
                      <td className="py-3 px-3 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                        <div>{formatMoney(t.cost)}</div>
                        {(t.deposit || 0) > 0 && (
                          <div className="text-[11px] text-amber-400">
                            مدفوع: {formatMoney(t.deposit || 0)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex flex-col gap-1 items-start">
                          <button
                            type="button"
                            onClick={() => onToggleReturned(t.id)}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold border cursor-pointer ${
                              t.returnedToCustomer
                                ? 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30'
                                : 'bg-amber-500/15 text-amber-400 border-amber-500/30'
                            }`}
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>{t.returnedToCustomer ? 'استُلم بالمحل' : 'في انتظار العودة'}</span>
                          </button>
                          {t.stockRestored && (
                            <span className="text-[10px] text-emerald-400">تم إرجاعه للمخزون</span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center justify-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onRestoreTicket(t.id)}
                            className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold bg-cyan-400/15 text-cyan-300 border border-cyan-400/30 hover:bg-cyan-400/25 whitespace-nowrap cursor-pointer"
                            title="إرجاع التذكرة لقائمة الطلبات"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                            <span>إرجاع للطلبات</span>
                          </button>
                          {t.customerPhone && (
                            <a
                              href={`https://wa.me/${formatWhatsAppPhone(t.customerPhone)}?text=${waText}`}
                              target="_blank"
                              rel="noreferrer"
                              className="p-1.5 rounded-lg hover:bg-white/10 text-emerald-400"
                              title="مراسلة واتساب"
                            >
                              <MessageCircle className="w-4 h-4" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => onDeleteTicket(t)}
                            className="p-1.5 rounded-lg hover:bg-white/10 text-rose-400 cursor-pointer"
                            title="حذف نهائي"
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
    </div>
  );
}
