import { useMemo, useState, type DragEvent, type FormEvent } from 'react';
import {
  AlarmClock,
  ArrowDown,
  ArrowUp,
  BellRing,
  CalendarClock,
  CheckCircle2,
  GripVertical,
  ListChecks,
  Pencil,
  Plus,
  Repeat,
  Scissors,
  Search,
  Trash2,
  Volume2,
  X,
} from 'lucide-react';
import type {
  ReminderItem,
  ReminderRepeat,
  TaskChecklistItem,
  TaskItem,
  TaskPriority,
  TaskSortMode,
  TaskSourceType,
  TaskStatus,
  Ticket,
} from '../types/elgenius';
import { todayISO, uid } from '../utils/storage';
import { PrintExportMenu } from './PrintExportMenu';

interface TasksViewProps {
  tasks: TaskItem[];
  tickets: Ticket[];
  reminders: ReminderItem[];
  taskSortMode: TaskSortMode;
  watermark: boolean;
  appName?: string;
  appSubtitle?: string;
  customLogo?: string;
  onSave: (tasks: TaskItem[]) => void;
  onSaveReminders: (reminders: ReminderItem[]) => void;
  onChangeSortMode: (mode: TaskSortMode) => void;
  onTestAlarmSound: () => void;
  onRequestConfirm: (title: string, message: string, onConfirm: () => void) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const PRIORITIES: TaskPriority[] = ['عاجل', 'متوسط', 'عادي'];
const TASK_STATUSES: TaskStatus[] = ['في القائمة', 'قيد التنفيذ', 'تمت'];

const SORT_LABELS: Record<TaskSortMode, string> = {
  manual: 'يدوي (سحب وأسهم)',
  priority: 'حسب الأولوية (عاجل أولاً)',
  schedule: 'حسب أقرب موعد تسليم',
  status: 'حسب حالة التنفيذ',
};

const REPEAT_LABELS: Record<ReminderRepeat, string> = {
  once: 'مرة واحدة',
  daily: 'يومياً',
  weekly: 'أسبوعياً',
};

const PRIORITY_RANK: Record<TaskPriority, number> = {
  عاجل: 0,
  متوسط: 1,
  عادي: 2,
};

const STATUS_RANK: Record<TaskStatus, number> = {
  'قيد التنفيذ': 0,
  'في القائمة': 1,
  تمت: 2,
};

export function TasksView({
  tasks,
  tickets,
  reminders,
  taskSortMode,
  watermark,
  appName,
  appSubtitle,
  customLogo,
  onSave,
  onSaveReminders,
  onChangeSortMode,
  onTestAlarmSound,
  onRequestConfirm,
  onNotify,
}: TasksViewProps) {
  const [activeSubTab, setActiveSubTab] = useState<'tasks' | 'reminders'>('tasks');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('الكل');
  const [dragTaskId, setDragTaskId] = useState<string | null>(null);

  // Task Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [sourceType, setSourceType] = useState<TaskSourceType>('ticket');
  const [selectedTicketIds, setSelectedTicketIds] = useState<string[]>([]);
  const [ticketSearch, setTicketSearch] = useState('');

  const [title, setTitle] = useState('');
  const [nextSteps, setNextSteps] = useState('');
  const [priority, setPriority] = useState<TaskPriority>('عاجل');
  const [scheduledDate, setScheduledDate] = useState(todayISO());
  const [scheduledTime, setScheduledTime] = useState('');
  const [status, setStatus] = useState<TaskStatus>('في القائمة');
  const [checklist, setChecklist] = useState<TaskChecklistItem[]>([]);
  const [newStepText, setNewStepText] = useState('');

  // Reminder Modal state
  const [remModalOpen, setRemModalOpen] = useState(false);
  const [editingRemId, setEditingRemId] = useState<string | null>(null);
  const [remTitle, setRemTitle] = useState('');
  const [remNotes, setRemNotes] = useState('');
  const [remDate, setRemDate] = useState(todayISO());
  const [remTime, setRemTime] = useState('10:00');
  const [remRepeat, setRemRepeat] = useState<ReminderRepeat>('once');
  const [remPriority, setRemPriority] = useState<'عاجل' | 'عادي'>('عاجل');
  const [remClientName, setRemClientName] = useState('');
  const [remClientPhone, setRemClientPhone] = useState('');
  const [remOrderNumber, setRemOrderNumber] = useState('');
  const [remFilter, setRemFilter] = useState<'pending' | 'done' | 'all'>('pending');

  const orderedTasks = useMemo(() => {
    const copy = [...tasks];
    if (taskSortMode === 'priority') {
      return copy.sort((a, b) => {
        const pd = PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
        if (pd !== 0) return pd;
        return (a.order ?? 9999) - (b.order ?? 9999);
      });
    }
    if (taskSortMode === 'schedule') {
      return copy.sort((a, b) => {
        const da = `${a.scheduledDate || '9999-99-99'} ${a.scheduledTime || '23:59'}`;
        const db = `${b.scheduledDate || '9999-99-99'} ${b.scheduledTime || '23:59'}`;
        if (da !== db) return da.localeCompare(db);
        return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      });
    }
    if (taskSortMode === 'status') {
      return copy.sort((a, b) => {
        const sd = STATUS_RANK[a.status] - STATUS_RANK[b.status];
        if (sd !== 0) return sd;
        return PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority];
      });
    }
    return copy.sort((a, b) => (a.order ?? 9999) - (b.order ?? 9999));
  }, [tasks, taskSortMode]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orderedTasks.filter((t) => {
      if (statusFilter !== 'الكل' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.nextSteps.toLowerCase().includes(q) ||
        (t.customerName || '').toLowerCase().includes(q) ||
        (t.customerPhone || '').toLowerCase().includes(q) ||
        (t.ticketNumber || '').toLowerCase().includes(q) ||
        (t.deviceInfo || '').toLowerCase().includes(q)
      );
    });
  }, [orderedTasks, search, statusFilter]);

  const availableTickets = useMemo(() => {
    const q = ticketSearch.trim().toLowerCase();
    return tickets
      .filter((t) => !t.rejected && t.status !== 'تم التسليم')
      .filter((t) => {
        if (!q) return true;
        return (
          t.ticketNumber.toLowerCase().includes(q) ||
          t.customerName.toLowerCase().includes(q) ||
          (t.customerPhone || '').toLowerCase().includes(q) ||
          t.model.toLowerCase().includes(q) ||
          t.deviceType.toLowerCase().includes(q)
        );
      });
  }, [tickets, ticketSearch]);

  const sortedReminders = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...reminders]
      .filter((r) => {
        if (remFilter === 'pending' && r.done) return false;
        if (remFilter === 'done' && !r.done) return false;
        if (!q) return true;
        return (
          r.title.toLowerCase().includes(q) ||
          (r.notes || '').toLowerCase().includes(q) ||
          (r.clientName || '').toLowerCase().includes(q) ||
          (r.orderNumber || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        const ka = `${a.date} ${a.time}`;
        const kb = `${b.date} ${b.time}`;
        return ka.localeCompare(kb);
      });
  }, [reminders, remFilter, search]);

  const normalizeOrders = (list: TaskItem[]): TaskItem[] =>
    list.map((item, index) => ({ ...item, order: index + 1 }));

  const openAddModal = (initialMode: TaskSourceType = 'ticket') => {
    setEditingId(null);
    setSourceType(initialMode);
    setSelectedTicketIds([]);
    setTicketSearch('');
    setTitle('');
    setNextSteps('');
    setPriority('عاجل');
    setScheduledDate(todayISO());
    setScheduledTime('');
    setStatus('في القائمة');
    setChecklist([]);
    setNewStepText('');
    setModalOpen(true);
  };

  const openEditModal = (t: TaskItem) => {
    setEditingId(t.id);
    setSourceType(t.sourceType);
    setSelectedTicketIds(t.ticketId ? [t.ticketId] : []);
    setTitle(t.title);
    setNextSteps(t.nextSteps);
    setPriority(t.priority);
    setScheduledDate(t.scheduledDate || todayISO());
    setScheduledTime(t.scheduledTime || '');
    setStatus(t.status);
    setChecklist(t.checklist ? [...t.checklist] : []);
    setNewStepText('');
    setModalOpen(true);
  };

  const togglePickTicket = (ticket: Ticket) => {
    setSelectedTicketIds((prev) => {
      if (prev.includes(ticket.id)) {
        return prev.filter((id) => id !== ticket.id);
      }
      const next = [...prev, ticket.id];
      if (next.length === 1) {
        setTitle(`تشغيل ${ticket.deviceType} ${ticket.model || ''} — ${ticket.customerName}`.trim());
        setNextSteps(ticket.issue || 'تجهيز وتغليف الطلب وتسليمه لشركة الشحن');
        if (ticket.deliveryDate) setScheduledDate(ticket.deliveryDate);
      }
      return next;
    });
  };

  const handleAddChecklistStep = () => {
    const txt = newStepText.trim();
    if (!txt) return;
    setChecklist((prev) => [...prev, { id: uid('chk'), text: txt, done: false }]);
    setNewStepText('');
  };

  const handleSubmitTask = (e: FormEvent) => {
    e.preventDefault();

    if (editingId) {
      if (!title.trim()) {
        onNotify('error', 'يرجى كتابة عنوان المهمة');
        return;
      }
      const updated = tasks.map((t) =>
        t.id === editingId
          ? {
              ...t,
              title: title.trim(),
              nextSteps: nextSteps.trim(),
              priority,
              scheduledDate,
              scheduledTime: scheduledTime.trim(),
              status,
              checklist,
            }
          : t
      );
      onSave(normalizeOrders(updated));
      onNotify('success', 'تم تحديث مهمة الإنتاج بنجاح');
      setModalOpen(false);
      return;
    }

    if (sourceType === 'ticket') {
      if (selectedTicketIds.length === 0) {
        onNotify('error', 'اختر طلبية واحدة على الأقل لإضافتها لجدول التشغيل');
        return;
      }

      const newItems: TaskItem[] = selectedTicketIds
        .map((tid, idx) => {
          const tkt = tickets.find((x) => x.id === tid);
          if (!tkt) return null;
          const isSingle = selectedTicketIds.length === 1;
          return {
            id: uid('tsk'),
            order: tasks.length + idx + 1,
            sourceType: 'ticket' as const,
            ticketId: tkt.id,
            ticketNumber: tkt.ticketNumber,
            customerName: tkt.customerName,
            customerPhone: tkt.customerPhone,
            deviceInfo: `${tkt.deviceType}${tkt.model ? ' — ' + tkt.model : ''} (${tkt.totalPieces || 0} قطعة)`,
            title:
              isSingle && title.trim()
                ? title.trim()
                : `تشغيل ${tkt.deviceType} ${tkt.model || ''} (${tkt.customerName})`,
            nextSteps:
              isSingle && nextSteps.trim() ? nextSteps.trim() : tkt.issue,
            checklist: isSingle ? checklist : [],
            priority,
            scheduledDate,
            scheduledTime: scheduledTime.trim(),
            status,
            createdAt: Date.now() + idx,
          };
        })
        .filter(Boolean) as TaskItem[];

      onSave(normalizeOrders([...tasks, ...newItems]));
      onNotify(
        'success',
        newItems.length > 1
          ? `تمت إضافة ${newItems.length} طلبيات إلى جدول خط الإنتاج`
          : 'تمت إضافة مهمة الطلبية إلى جدول الإنتاج'
      );
      setModalOpen(false);
      return;
    }

    if (!title.trim()) {
      onNotify('error', 'يرجى إدخال عنوان المهمة');
      return;
    }
    const customTask: TaskItem = {
      id: uid('tsk'),
      order: tasks.length + 1,
      sourceType: 'custom',
      title: title.trim(),
      nextSteps: nextSteps.trim(),
      checklist,
      priority,
      scheduledDate,
      scheduledTime: scheduledTime.trim(),
      status,
      createdAt: Date.now(),
    };
    onSave(normalizeOrders([...tasks, customTask]));
    onNotify('success', 'تمت إضافة المهمة المخصصة بنجاح');
    setModalOpen(false);
  };

  const moveTask = (taskId: string, dir: -1 | 1) => {
    if (taskSortMode !== 'manual') {
      onChangeSortMode('manual');
    }
    const base = [...orderedTasks];
    const idx = base.findIndex((t) => t.id === taskId);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= base.length) return;
    const [moved] = base.splice(idx, 1);
    base.splice(targetIdx, 0, moved);
    onSave(normalizeOrders(base));
  };

  const handleDropTask = (e: DragEvent<HTMLDivElement>, targetId: string) => {
    e.preventDefault();
    if (!dragTaskId || dragTaskId === targetId) return;
    if (taskSortMode !== 'manual') {
      onChangeSortMode('manual');
    }
    const base = [...orderedTasks];
    const fromIdx = base.findIndex((t) => t.id === dragTaskId);
    const toIdx = base.findIndex((t) => t.id === targetId);
    if (fromIdx < 0 || toIdx < 0) return;
    const [moved] = base.splice(fromIdx, 1);
    base.splice(toIdx, 0, moved);
    onSave(normalizeOrders(base));
    setDragTaskId(null);
    onNotify('success', 'تم تحديث ترتيب المهمات يدوياً');
  };

  const cycleStatus = (task: TaskItem) => {
    const nextIdx = (TASK_STATUSES.indexOf(task.status) + 1) % TASK_STATUSES.length;
    const nextStatus = TASK_STATUSES[nextIdx];
    onSave(
      tasks.map((t) => (t.id === task.id ? { ...t, status: nextStatus } : t))
    );
  };

  const toggleChecklistItem = (taskId: string, itemId: string) => {
    onSave(
      tasks.map((t) => {
        if (t.id !== taskId) return t;
        return {
          ...t,
          checklist: (t.checklist || []).map((c) =>
            c.id === itemId ? { ...c, done: !c.done } : c
          ),
        };
      })
    );
  };

  const handleDeleteTask = (task: TaskItem) => {
    onRequestConfirm(
      'حذف مهمة',
      `هل أنت متأكد من حذف المهمة "${task.title}"؟`,
      () => {
        onSave(normalizeOrders(tasks.filter((t) => t.id !== task.id)));
        onNotify('success', 'تم حذف المهمة');
      }
    );
  };

  // Reminder Handlers
  const openAddReminderModal = () => {
    setEditingRemId(null);
    setRemTitle('');
    setRemNotes('');
    setRemDate(todayISO());
    setRemTime('12:00');
    setRemRepeat('once');
    setRemPriority('عاجل');
    setRemClientName('');
    setRemClientPhone('');
    setRemOrderNumber('');
    setRemModalOpen(true);
  };

  const openEditReminderModal = (rem: ReminderItem) => {
    setEditingRemId(rem.id);
    setRemTitle(rem.title);
    setRemNotes(rem.notes);
    setRemDate(rem.date);
    setRemTime(rem.time);
    setRemRepeat(rem.repeat);
    setRemPriority(rem.priority);
    setRemClientName(rem.clientName || '');
    setRemClientPhone(rem.clientPhone || '');
    setRemOrderNumber(rem.orderNumber || '');
    setRemModalOpen(true);
  };

  const handleSubmitReminder = (e: FormEvent) => {
    e.preventDefault();
    if (!remTitle.trim()) {
      onNotify('error', 'يرجى كتابة عنوان التذكير');
      return;
    }
    if (!remDate || !remTime) {
      onNotify('error', 'يرجى تحديد التاريخ والوقت');
      return;
    }

    if (editingRemId) {
      onSaveReminders(
        reminders.map((r) =>
          r.id === editingRemId
            ? {
                ...r,
                title: remTitle.trim(),
                notes: remNotes.trim(),
                date: remDate,
                time: remTime,
                repeat: remRepeat,
                priority: remPriority,
                clientName: remClientName.trim() || undefined,
                clientPhone: remClientPhone.trim() || undefined,
                orderNumber: remOrderNumber.trim() || undefined,
                lastTriggeredDate: undefined,
                snoozedUntil: undefined,
              }
            : r
        )
      );
      onNotify('success', 'تم تحديث التذكير بنجاح');
    } else {
      const next: ReminderItem = {
        id: uid('rem'),
        title: remTitle.trim(),
        notes: remNotes.trim(),
        date: remDate,
        time: remTime,
        repeat: remRepeat,
        priority: remPriority,
        clientName: remClientName.trim() || undefined,
        clientPhone: remClientPhone.trim() || undefined,
        orderNumber: remOrderNumber.trim() || undefined,
        done: false,
        createdAt: Date.now(),
      };
      onSaveReminders([next, ...reminders]);
      onNotify('success', `تم ضبط المنبه ليوم ${remDate} الساعة ${remTime}`);
    }
    setRemModalOpen(false);
  };

  const toggleReminderDone = (rem: ReminderItem) => {
    onSaveReminders(
      reminders.map((r) =>
        r.id === rem.id
          ? { ...r, done: !r.done, snoozedUntil: undefined }
          : r
      )
    );
  };

  const handleDeleteReminder = (rem: ReminderItem) => {
    onRequestConfirm(
      'حذف التذكير',
      `هل تريد حذف التذكير "${rem.title}"؟`,
      () => {
        onSaveReminders(reminders.filter((r) => r.id !== rem.id));
        onNotify('success', 'تم حذف التذكير');
      }
    );
  };

  const activeTasksCount = orderedTasks.filter((t) => t.status !== 'تمت').length;
  const activeRemindersCount = reminders.filter((r) => !r.done).length;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold">
            مهمات خطوط الإنتاج والتنبيهات المجدولة
          </h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            متابعة مراحل القص والتشطيب مع منبهات تلقائية لمواعيد التسليم وتحصيل الباقي
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <PrintExportMenu
            onNotify={onNotify}
            getPayload={() => ({
              title:
                activeSubTab === 'tasks'
                  ? 'جدول مهمات خطوط الإنتاج'
                  : 'جدول التذكيرات والمواعيد',
              filenameBase:
                activeSubTab === 'tasks' ? 'factory_tasks' : 'factory_reminders',
              watermark,
              appName,
              appSubtitle,
              customLogo,
              columns:
                activeSubTab === 'tasks'
                  ? [
                      { key: 'order', label: 'الترتيب' },
                      { key: 'source', label: 'الطلبية' },
                      { key: 'customer', label: 'المكتب / العميل' },
                      { key: 'title', label: 'المهمة' },
                      { key: 'nextSteps', label: 'التفاصيل' },
                      { key: 'priority', label: 'الأولوية' },
                      { key: 'schedule', label: 'الموعد' },
                      { key: 'status', label: 'الحالة' },
                    ]
                  : [
                      { key: 'title', label: 'التذكير' },
                      { key: 'date', label: 'التاريخ' },
                      { key: 'time', label: 'الوقت' },
                      { key: 'repeat', label: 'التكرار' },
                      { key: 'client', label: 'العميل / الطلبية' },
                      { key: 'status', label: 'الحالة' },
                    ],
              rows:
                activeSubTab === 'tasks'
                  ? filtered.map((t, idx) => ({
                      order: `#${idx + 1}`,
                      source:
                        t.sourceType === 'ticket'
                          ? t.ticketNumber || 'طلبية'
                          : 'مهمة محل',
                      customer: t.customerName || '—',
                      title: t.title,
                      nextSteps: t.nextSteps,
                      priority: t.priority,
                      schedule: `${t.scheduledDate}${t.scheduledTime ? ' ' + t.scheduledTime : ''}`,
                      status: t.status,
                    }))
                  : sortedReminders.map((r) => ({
                      title: r.title,
                      date: r.date,
                      time: r.time,
                      repeat: REPEAT_LABELS[r.repeat],
                      client: `${r.clientName || '—'} ${r.orderNumber ? `(${r.orderNumber})` : ''}`,
                      status: r.done ? 'تم التنفيذ' : 'قيد الانتظار',
                    })),
              totalsLabel:
                activeSubTab === 'tasks' ? 'إجمالي المهام' : 'إجمالي التذكيرات',
              totalsValue:
                activeSubTab === 'tasks'
                  ? `${filtered.length} مهمة`
                  : `${sortedReminders.length} تذكير`,
            })}
          />

          {activeSubTab === 'tasks' ? (
            <>
              <button
                type="button"
                onClick={() => openAddModal('ticket')}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold text-slate-950 whitespace-nowrap shrink-0 cursor-pointer hover:brightness-110"
                style={{ backgroundColor: 'var(--primary)' }}
              >
                <Scissors className="w-4 h-4" />
                <span>من طلبيات التوريد</span>
              </button>
              <button
                type="button"
                onClick={() => openAddModal('custom')}
                className="flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-bold border hover:bg-white/10 whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-panel-alt)',
                }}
              >
                <Plus className="w-4 h-4 text-cyan-400" />
                <span>مهمة جديدة</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onTestAlarmSound}
                className="flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-semibold border hover:bg-white/10 cursor-pointer"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-panel-alt)',
                }}
              >
                <Volume2 className="w-4 h-4 text-amber-400" />
                <span>اختبار صوت المنبه</span>
              </button>
              <button
                type="button"
                onClick={openAddReminderModal}
                className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold text-slate-950 whitespace-nowrap shrink-0 cursor-pointer hover:brightness-110"
                style={{ backgroundColor: 'var(--primary)' }}
              >
                <BellRing className="w-4 h-4" />
                <span>إضافة تذكير بوقت محدد</span>
              </button>
            </>
          )}
        </div>
      </div>

      {/* Sub-Tabs Switcher: Tasks vs Timed Reminders */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-2"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setActiveSubTab('tasks')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-all ${
              activeSubTab === 'tasks' ? 'text-slate-950 shadow' : 'hover:bg-white/5'
            }`}
            style={
              activeSubTab === 'tasks'
                ? { backgroundColor: 'var(--primary)' }
                : { color: 'var(--text-muted)' }
            }
          >
            <Scissors className="w-4 h-4" />
            <span>مهمات الإنتاج ({activeTasksCount} نشطة)</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveSubTab('reminders')}
            className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-all ${
              activeSubTab === 'reminders' ? 'text-slate-950 shadow' : 'hover:bg-white/5'
            }`}
            style={
              activeSubTab === 'reminders'
                ? { backgroundColor: 'var(--primary)' }
                : { color: 'var(--text-muted)' }
            }
          >
            <AlarmClock className="w-4 h-4" />
            <span>التذكيرات والمنبهات ({activeRemindersCount} مفعّل)</span>
          </button>
        </div>

        {activeSubTab === 'tasks' && (
          <div className="flex items-center gap-2 px-2">
            <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              طريقة الترتيب:
            </span>
            <select
              value={taskSortMode}
              onChange={(e) => {
                const mode = e.target.value as TaskSortMode;
                onChangeSortMode(mode);
                onNotify('success', `تم تغيير ترتيب المهام إلى: ${SORT_LABELS[mode]}`);
              }}
              className="px-2.5 py-1.5 rounded-lg border text-xs font-bold"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {Object.entries(SORT_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* Filter Bar */}
      <div
        className="rounded-xl border p-3.5 flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={
              activeSubTab === 'tasks'
                ? 'بحث بالمهمة، رقم الطلبية، اسم المكتب أو التاجر...'
                : 'بحث في التذكيرات والمواعيد...'
            }
            className="w-full pr-9 pl-3 py-2 rounded-lg border text-sm focus:outline-none focus:border-cyan-400"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
          />
        </div>

        {activeSubTab === 'tasks' ? (
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {['الكل', ...TASK_STATUSES].map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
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
        ) : (
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(
              [
                { id: 'pending', label: 'القادمة والنشطة' },
                { id: 'done', label: 'تم تنفيذها' },
                { id: 'all', label: 'الكل' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setRemFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
                  remFilter === f.id ? 'text-slate-950' : 'hover:bg-white/5'
                }`}
                style={
                  remFilter === f.id
                    ? { backgroundColor: 'var(--primary)' }
                    : { color: 'var(--text-muted)' }
                }
              >
                {f.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* TASKS TAB */}
      {activeSubTab === 'tasks' ? (
        <div className="space-y-3">
          {filtered.length === 0 ? (
            <div
              className="rounded-xl border p-10 text-center text-sm"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              لا توجد مهام مسجلة حالياً. اضغط «من تذاكر الطلبات» لربط طلب أو «مهمة جديدة».
            </div>
          ) : (
            filtered.map((task, visualIndex) => {
              const isDone = task.status === 'تمت';
              return (
                <div
                  key={task.id}
                  draggable
                  onDragStart={() => setDragTaskId(task.id)}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => handleDropTask(e, task.id)}
                  className={`rounded-xl border p-4 transition-all ${
                    isDone ? 'opacity-65' : ''
                  }`}
                  style={{
                    backgroundColor: 'var(--bg-panel)',
                    borderColor:
                      task.priority === 'عاجل' && !isDone
                        ? 'rgba(239, 68, 68, 0.45)'
                        : 'var(--border-subtle)',
                  }}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="flex items-start gap-3 flex-1 min-w-[260px]">
                      <div
                        className="flex flex-col items-center gap-1 pt-0.5 cursor-grab active:cursor-grabbing select-none"
                        title="اسحب لإعادة الترتيب"
                      >
                        <GripVertical className="w-4 h-4 opacity-50" />
                        <span
                          className="font-mono-num text-sm font-extrabold"
                          style={{ color: 'var(--primary)' }}
                        >
                          #{visualIndex + 1}
                        </span>
                      </div>

                      <div className="flex-1 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {task.sourceType === 'ticket' ? (
                            <span className="font-mono-num font-bold text-cyan-400">
                              طلبية {task.ticketNumber}
                            </span>
                          ) : (
                            <span className="font-semibold text-violet-400">
                              مهمة محل
                            </span>
                          )}
                          <span>·</span>
                          <span
                            className={`font-bold ${
                              task.priority === 'عاجل'
                                ? 'text-rose-400'
                                : task.priority === 'متوسط'
                                  ? 'text-amber-400'
                                  : 'text-emerald-400'
                            }`}
                          >
                            أولوية: {task.priority}
                          </span>
                          <span>·</span>
                          <span
                            className="inline-flex items-center gap-1 font-mono-num"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <CalendarClock className="w-3.5 h-3.5" />
                            {task.scheduledDate}
                            {task.scheduledTime ? ` (${task.scheduledTime})` : ''}
                          </span>
                        </div>

                        <h3 className={`text-base font-bold ${isDone ? 'line-through' : ''}`}>
                          {task.title}
                        </h3>

                        {(task.customerName || task.deviceInfo) && (
                          <div
                            className="text-xs flex flex-wrap gap-3"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {task.customerName && (
                              <span>
                                المكتب/العميل:{' '}
                                <strong style={{ color: 'var(--text-main)' }}>
                                  {task.customerName}
                                </strong>
                              </span>
                            )}
                            {task.customerPhone && (
                              <span className="font-mono-num">
                                هاتف:{' '}
                                <strong style={{ color: 'var(--primary)' }}>
                                  {task.customerPhone}
                                </strong>
                              </span>
                            )}
                            {task.deviceInfo && <span>الموديل: {task.deviceInfo}</span>}
                          </div>
                        )}

                        {task.nextSteps && (
                          <div
                            className="text-xs sm:text-sm rounded-lg p-2.5 mt-2 border"
                            style={{
                              backgroundColor: 'var(--bg-panel-alt)',
                              borderColor: 'var(--border-subtle)',
                            }}
                          >
                            <span className="font-bold text-cyan-400 ml-1">
                              خطوات التنفيذ:
                            </span>
                            <span>{task.nextSteps}</span>
                          </div>
                        )}

                        {task.checklist && task.checklist.length > 0 && (
                          <div className="pt-2 space-y-1.5">
                            {task.checklist.map((step) => (
                              <label
                                key={step.id}
                                className="flex items-center gap-2 text-xs sm:text-sm cursor-pointer select-none"
                              >
                                <input
                                  type="checkbox"
                                  checked={step.done}
                                  onChange={() => toggleChecklistItem(task.id, step.id)}
                                  className="w-4 h-4 accent-cyan-400 cursor-pointer"
                                />
                                <span className={step.done ? 'line-through opacity-60' : ''}>
                                  {step.text}
                                </span>
                              </label>
                            ))}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveTask(task.id, -1)}
                        className="p-1.5 rounded-lg border hover:bg-white/10 cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)' }}
                        title="تقديم للأعلى"
                      >
                        <ArrowUp className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveTask(task.id, 1)}
                        className="p-1.5 rounded-lg border hover:bg-white/10 cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)' }}
                        title="تأخير للأسفل"
                      >
                        <ArrowDown className="w-4 h-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => cycleStatus(task)}
                        className={`flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border ${
                          task.status === 'تمت'
                            ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                            : task.status === 'قيد التنفيذ'
                              ? 'bg-cyan-500/20 border-cyan-500/50 text-cyan-300'
                              : 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{task.status}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openEditModal(task)}
                        className="p-1.5 rounded-lg hover:bg-white/10 text-cyan-400 cursor-pointer"
                        title="تعديل"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteTask(task)}
                        className="p-1.5 rounded-lg hover:bg-white/10 text-rose-400 cursor-pointer"
                        title="حذف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      ) : (
        /* REMINDERS & TIMED ALARMS TAB */
        <div className="space-y-3">
          {sortedReminders.length === 0 ? (
            <div
              className="rounded-xl border p-10 text-center text-sm space-y-2"
              style={{
                backgroundColor: 'var(--bg-panel)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-muted)',
              }}
            >
              <AlarmClock className="w-10 h-10 mx-auto opacity-50" />
              <p>
                لا توجد تذكيرات مسجلة في هذا التصنيف. اضغط «إضافة تذكير بوقت محدد» وسيقوم البرنامج بتنبيهك بالصوت والرسالة في الموعد المحدد!
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {sortedReminders.map((rem) => {
                const isToday = rem.date === todayISO();
                const isOverdue = !rem.done && `${rem.date} ${rem.time}` < `${todayISO()} ${new Date().toTimeString().slice(0, 5)}`;
                return (
                  <div
                    key={rem.id}
                    className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-all ${
                      rem.done ? 'opacity-60' : ''
                    }`}
                    style={{
                      backgroundColor: 'var(--bg-panel)',
                      borderColor:
                        !rem.done && rem.priority === 'عاجل'
                          ? 'rgba(244, 63, 94, 0.5)'
                          : isToday && !rem.done
                            ? 'var(--primary)'
                            : 'var(--border-subtle)',
                    }}
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span
                            className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${
                              rem.done
                                ? 'bg-emerald-500/20 text-emerald-300'
                                : isOverdue
                                  ? 'bg-rose-500/20 text-rose-300'
                                  : isToday
                                    ? 'bg-cyan-500/20 text-cyan-300'
                                    : 'bg-amber-500/15 text-amber-300'
                            }`}
                          >
                            {rem.done
                              ? 'منفّذ'
                              : isOverdue
                                ? 'متأخر عن الموعد'
                                : isToday
                                  ? 'موعد اليوم'
                                  : 'مجدول'}
                          </span>
                          <span className="inline-flex items-center gap-1 text-xs font-mono-num font-bold" style={{ color: 'var(--primary)' }}>
                            <AlarmClock className="w-3.5 h-3.5" />
                            {rem.date} · {rem.time}
                          </span>
                          {rem.repeat !== 'once' && (
                            <span className="inline-flex items-center gap-1 text-[11px] px-2 py-0.5 rounded bg-violet-500/20 text-violet-300 font-semibold">
                              <Repeat className="w-3 h-3" />
                              {REPEAT_LABELS[rem.repeat]}
                            </span>
                          )}
                        </div>
                        <span
                          className={`text-[11px] font-bold ${
                            rem.priority === 'عاجل' ? 'text-rose-400' : 'text-slate-400'
                          }`}
                        >
                          {rem.priority}
                        </span>
                      </div>

                      <h3 className={`text-base font-bold ${rem.done ? 'line-through' : ''}`}>
                        {rem.title}
                      </h3>
                      {rem.notes && (
                        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                          {rem.notes}
                        </p>
                      )}
                      {(rem.clientName || rem.orderNumber) && (
                        <div className="text-xs flex flex-wrap gap-3 pt-1" style={{ color: 'var(--text-muted)' }}>
                          {rem.clientName && (
                            <span>
                              العميل/المكتب: <strong style={{ color: 'var(--text-main)' }}>{rem.clientName}</strong>
                            </span>
                          )}
                          {rem.orderNumber && (
                            <span className="font-mono-num text-cyan-400 font-bold">
                              {rem.orderNumber}
                            </span>
                          )}
                        </div>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                      <button
                        type="button"
                        onClick={() => toggleReminderDone(rem)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border ${
                          rem.done
                            ? 'bg-slate-500/20 border-slate-500/40 text-slate-300'
                            : 'bg-emerald-500/20 border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/30'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>{rem.done ? 'إعادة التفعيل' : 'تم التنفيذ'}</span>
                      </button>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditReminderModal(rem)}
                          className="p-1.5 rounded-lg hover:bg-white/10 text-cyan-400 cursor-pointer"
                          title="تعديل التذكير"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteReminder(rem)}
                          className="p-1.5 rounded-lg hover:bg-white/10 text-rose-400 cursor-pointer"
                          title="حذف التذكير"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Add / Edit Task Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
          <div
            className="w-full max-w-2xl rounded-2xl border p-6 shadow-2xl animate-[elgeniusFadeUp_0.2s_ease-out] my-6"
            style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold">
                {editingId ? 'تعديل مهمة الإنتاج' : 'إضافة مهمة جديدة لخط الإنتاج'}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {!editingId && (
              <div
                className="grid grid-cols-2 gap-2.5 mb-4 p-1 rounded-xl border"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => setSourceType('ticket')}
                  className={`py-2 px-3 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                    sourceType === 'ticket' ? 'text-slate-950' : ''
                  }`}
                  style={
                    sourceType === 'ticket'
                      ? { backgroundColor: 'var(--primary)' }
                      : { color: 'var(--text-muted)' }
                  }
                >
                  اختيار من طلبيات التوريد
                </button>
                <button
                  type="button"
                  onClick={() => setSourceType('custom')}
                  className={`py-2 px-3 rounded-lg text-xs sm:text-sm font-bold cursor-pointer transition-colors ${
                    sourceType === 'custom' ? 'text-slate-950' : ''
                  }`}
                  style={
                    sourceType === 'custom'
                      ? { backgroundColor: 'var(--primary)' }
                      : { color: 'var(--text-muted)' }
                  }
                >
                  مهمة محل خاصة
                </button>
              </div>
            )}

            <form onSubmit={handleSubmitTask} className="space-y-4">
              {!editingId && sourceType === 'ticket' && (
                <div className="space-y-2.5">
                  <label className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                    اختر الطلبات بالترتيب المطلوب تجهيزها به (مختار: {selectedTicketIds.length})
                  </label>
                  <input
                    type="text"
                    value={ticketSearch}
                    onChange={(e) => setTicketSearch(e.target.value)}
                    placeholder="ابحث برقم الطلب أو اسم العميل أو المنتج..."
                    className="w-full px-3 py-2 rounded-lg border text-xs sm:text-sm"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                  <div
                    className="max-h-52 overflow-y-auto rounded-xl border divide-y"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  >
                    {availableTickets.length === 0 ? (
                      <div className="p-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                        لا توجد طلبيات قيد التشغيل متاحة.
                      </div>
                    ) : (
                      availableTickets.map((tkt) => {
                        const orderIdx = selectedTicketIds.indexOf(tkt.id);
                        const isPicked = orderIdx >= 0;
                        return (
                          <button
                            key={tkt.id}
                            type="button"
                            onClick={() => togglePickTicket(tkt)}
                            className={`w-full text-right p-3 flex items-center justify-between gap-3 hover:bg-white/5 transition-colors cursor-pointer ${
                              isPicked ? 'bg-cyan-500/10' : ''
                            }`}
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <div className="min-w-0">
                              <div className="text-xs sm:text-sm font-bold flex items-center gap-2">
                                <span className="font-mono-num text-cyan-400">{tkt.ticketNumber}</span>
                                <span>{tkt.customerName}</span>
                              </div>
                              <div className="text-xs truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                {tkt.deviceType} {tkt.model} · {tkt.totalPieces || 0} قطعة
                              </div>
                            </div>
                            <div className="shrink-0 text-xs font-bold">
                              {isPicked ? (
                                <span className="px-2.5 py-1 rounded-lg text-slate-950 bg-cyan-400">
                                  ترتيب #{orderIdx + 1}
                                </span>
                              ) : (
                                <span style={{ color: 'var(--text-muted)' }}>{tkt.status}</span>
                              )}
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}

              {(sourceType === 'custom' || editingId || selectedTicketIds.length <= 1) && (
                <>
                  <div>
                    <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                      عنوان المهمة
                    </label>
                    <input
                      type="text"
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      required={sourceType === 'custom' || Boolean(editingId)}
                      placeholder="مثال: قص 200 هودي ميلتون + تسليم خط الأوفر"
                      className="w-full px-3 py-2 rounded-lg border text-sm"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                      الخطوات والملاحظات الفنية
                    </label>
                    <textarea
                      rows={2}
                      value={nextSteps}
                      onChange={(e) => setNextSteps(e.target.value)}
                      placeholder="تفاصيل المقاسات، الخامات، أو مرحلة التشطيب المطلوبة..."
                      className="w-full px-3 py-2 rounded-lg border text-sm"
                      style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                    />
                  </div>

                  <div className="space-y-2">
                    <label className="flex items-center gap-1.5 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                      <ListChecks className="w-4 h-4 text-cyan-400" />
                      <span>مراحل فرعية (Checklist)</span>
                    </label>
                    <div className="flex items-center gap-2">
                      <input
                        type="text"
                        value={newStepText}
                        onChange={(e) => setNewStepText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddChecklistStep();
                          }
                        }}
                        placeholder="أضف خطوة (مثل: مراجعة الألوان، تغليف، تسليم للمندوب)..."
                        className="flex-1 px-3 py-1.5 rounded-lg border text-xs sm:text-sm"
                        style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                      />
                      <button
                        type="button"
                        onClick={handleAddChecklistStep}
                        className="px-3 py-1.5 rounded-lg text-xs font-bold border hover:bg-white/10 cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        + خطوة
                      </button>
                    </div>
                    {checklist.length > 0 && (
                      <div className="space-y-1 max-h-28 overflow-y-auto">
                        {checklist.map((c, idx) => (
                          <div
                            key={c.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg text-xs border"
                            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                          >
                            <span>
                              {idx + 1}. {c.text}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setChecklist((prev) => prev.filter((x) => x.id !== c.id))
                              }
                              className="text-rose-400 hover:opacity-80 cursor-pointer"
                            >
                              حذف
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    الأولوية
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as TaskPriority)}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  >
                    {PRIORITIES.map((p) => (
                      <option key={p} value={p}>
                        {p}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    الحالة
                  </label>
                  <select
                    value={status}
                    onChange={(e) => setStatus(e.target.value as TaskStatus)}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  >
                    {TASK_STATUSES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    التاريخ المجدول
                  </label>
                  <input
                    type="date"
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border text-sm font-mono-num"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    الوقت (اختياري)
                  </label>
                  <input
                    type="time"
                    value={scheduledTime}
                    onChange={(e) => setScheduledTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border text-sm font-mono-num"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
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
                  حفظ في جدول الإنتاج
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Add / Edit Reminder Modal */}
      {remModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4 overflow-y-auto">
          <div
            className="w-full max-w-lg rounded-2xl border p-6 shadow-2xl animate-[elgeniusFadeUp_0.2s_ease-out]"
            style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <BellRing className="w-5 h-5" style={{ color: 'var(--primary)' }} />
                <h3 className="text-lg font-bold">
                  {editingRemId ? 'تعديل التذكير' : 'إضافة تذكير ومنبه تلقائي'}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRemModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmitReminder} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  عنوان التذكير (ما الذي تريد أن يذكرك به البرنامج؟) *
                </label>
                <input
                  type="text"
                  required
                  value={remTitle}
                  onChange={(e) => setRemTitle(e.target.value)}
                  placeholder="مثال: تسليم شحنة العميل أحمد أو متابعة تحويل انستاباي"
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                />
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    التاريخ
                  </label>
                  <input
                    type="date"
                    required
                    value={remDate}
                    onChange={(e) => setRemDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border text-sm font-mono-num"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    الساعة
                  </label>
                  <input
                    type="time"
                    required
                    value={remTime}
                    onChange={(e) => setRemTime(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border text-sm font-mono-num"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    التكرار
                  </label>
                  <select
                    value={remRepeat}
                    onChange={(e) => setRemRepeat(e.target.value as ReminderRepeat)}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  >
                    <option value="once">مرة واحدة</option>
                    <option value="daily">يومياً في نفس الوقت</option>
                    <option value="weekly">أسبوعياً</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    الأهمية
                  </label>
                  <select
                    value={remPriority}
                    onChange={(e) => setRemPriority(e.target.value as 'عاجل' | 'عادي')}
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  >
                    <option value="عاجل">عاجل (تنبيه بارز)</option>
                    <option value="عادي">عادي</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    اسم المكتب / العميل (اختياري)
                  </label>
                  <input
                    type="text"
                    value={remClientName}
                    onChange={(e) => setRemClientName(e.target.value)}
                    placeholder="مكتب الصفوة"
                    className="w-full px-3 py-2 rounded-lg border text-sm"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                    رقم الطلبية (اختياري)
                  </label>
                  <input
                    type="text"
                    value={remOrderNumber}
                    onChange={(e) => setRemOrderNumber(e.target.value)}
                    placeholder="ORD-1001"
                    className="w-full px-3 py-2 rounded-lg border text-sm font-mono-num"
                    style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  تفاصيل إضافية للتذكير
                </label>
                <textarea
                  rows={2}
                  value={remNotes}
                  onChange={(e) => setRemNotes(e.target.value)}
                  placeholder="مثال: تحصيل المبلغ المتبقي عند الاستلام من المندوب..."
                  className="w-full px-3 py-2 rounded-lg border text-sm"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                />
              </div>

              <div className="flex justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setRemModalOpen(false)}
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
                  حفظ التذكير
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
