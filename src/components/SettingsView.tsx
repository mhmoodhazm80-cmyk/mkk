import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  Building2,
  CalendarCheck2,
  Download,
  FolderSync,
  ImagePlus,
  LayoutGrid,
  ListOrdered,
  Lock,
  Monitor,
  MousePointerClick,
  Palette,
  Printer,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  AppSettings,
  DailySnapshot,
  DashboardStyleId,
  ElgeniusDB,
  MouseEffectId,
  TaskSortMode,
  ThemeId,
} from '../types/elgenius';
import {
  downloadBackupJSON,
  parseAndValidateBackupJSON,
  saveBackupToPickedFolder,
} from '../utils/backup';
import {
  formatMoney,
  getActiveLogo,
  loadDailySnapshots,
  saveDailySnapshot,
} from '../utils/storage';

interface SettingsViewProps {
  db: ElgeniusDB;
  onUpdateSettings: (patch: Partial<AppSettings>) => void;
  onRestoreDB: (nextDb: ElgeniusDB) => void;
  onClearAllData: () => void;
  onRequestConfirm: (title: string, message: string, onConfirm: () => void) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const THEMES: {
  id: ThemeId;
  name: string;
  desc: string;
  swatch: string;
  bgSwatch: string;
}[] = [
  { id: 'default', name: 'السماوي الصناعي', desc: 'كحلي عميق مع شبكة تقنية', swatch: '#06b6d4', bgSwatch: '#0b1120' },
  { id: 'crimson', name: 'الذئب القرمزي', desc: 'داكن حاد بلمسة قرمزية', swatch: '#ef4444', bgSwatch: '#0d090f' },
  { id: 'emerald', name: 'الزمردي الكلاسيكي', desc: 'زمردي مريح بحواف ناعمة', swatch: '#10b981', bgSwatch: '#071311' },
  { id: 'violet', name: 'البنفسجي الملكي', desc: 'توهج أرجواني بأسلوب عصري', swatch: '#8b5cf6', bgSwatch: '#0c0a18' },
  { id: 'amber', name: 'الذهبي الكهرماني', desc: 'فخم بلمسات ذهبية دافئة', swatch: '#f59e0b', bgSwatch: '#120f08' },
  { id: 'arctic', name: 'الجليدي القطبي', desc: 'أزرق سماوي ثلجي نقي', swatch: '#38bdf8', bgSwatch: '#061019' },
  { id: 'rose', name: 'الوردي الماجنتا', desc: 'نيون وردي وتفصيل أزياء', swatch: '#ec4899', bgSwatch: '#140812' },
  { id: 'cobalt', name: 'الأزرق التنفيذي', desc: 'كوبالت عميق واحترافي', swatch: '#3b82f6', bgSwatch: '#070c1a' },
  { id: 'lime', name: 'الليموني التقني', desc: 'نيون ليموني حاد وعالي التباين', swatch: '#84cc16', bgSwatch: '#091107' },
  { id: 'obsidian', name: 'البلاتيني الفاخر', desc: 'أسود معدني مع فضي ناعم', swatch: '#e4e4e7', bgSwatch: '#09090b' },
];

const MOUSE_EFFECTS: { id: MouseEffectId; label: string; desc: string }[] = [
  { id: 'smoke', label: '1. دخان نيون', desc: 'أثر دخان ناعم خلف المؤشر' },
  { id: 'fire', label: '2. نار وشرارات', desc: 'لهب وشرار متوهج يتبع الحركة' },
  { id: 'water', label: '3. موج ماء', desc: 'تموجات دائرية مائية متتالية' },
  { id: 'lightning', label: '4. برق كهربائي', desc: 'شحنات كهربائية بين نقاط الحركة' },
  { id: 'stars', label: '5. نجوم كونية', desc: 'نجوم دوّارة ملونة تتناثر خلف الماوس' },
  { id: 'snow', label: '6. تساقط ثلج', desc: 'ندفات ثلج ناعمة هابطة' },
  { id: 'bubbles', label: '7. فقاعات زجاجية', desc: 'فقاعات شفافة ترتفع لأعلى' },
  { id: 'matrix', label: '8. مطر رقمي', desc: 'أرقام ورموز خضراء بأسلوب الماتريكس' },
  { id: 'laser', label: '9. خيط ليزر', desc: 'مسار ضوئي متوهج متصل' },
  { id: 'confetti', label: '10. ألوان احتفالية', desc: 'قصاصات ملونة متطايرة' },
  { id: 'none', label: 'بدون تأثير', desc: 'إيقاف التأثيرات التفاعلية للماوس' },
];

const DASHBOARD_STYLES: { id: DashboardStyleId; title: string; desc: string }[] = [
  { id: 'classic', title: '1. القياسي الشامل', desc: '8 بطاقات + تقفيل اليوم + توزيع الشحن + الرسم البياني' },
  { id: 'executive', title: '2. الموردين والشحن', desc: 'يركز على أرصدة شركات الشحن والموردين وعملاء الجملة' },
  { id: 'production', title: '3. لوحة تتبع الطلبات (Kanban)', desc: 'توزيع التذاكر: لسه بيجهز / لسه بيتسلم / تم التسليم' },
  { id: 'finance', title: '4. الخزنة والتحويلات', desc: 'يركز على انستاباي وفودافون كاش والنقدي والمتبقي' },
  { id: 'compact', title: '5. الوضع السريع المضغوط', desc: 'أزرار اختصار فورية وأهم التنبيهات بأقل مساحة' },
];

const TASK_SORT_MODES: { id: TaskSortMode; title: string; desc: string }[] = [
  { id: 'manual', title: 'ترتيب يدوي (سحب وأسهم)', desc: 'تحكّم كامل بترتيب المهام حسب رغبتك' },
  { id: 'priority', title: 'حسب الأولوية (عاجل أولاً)', desc: 'يضع الطلبيات العاجلة دائماً في المقدمة' },
  { id: 'schedule', title: 'حسب أقرب موعد تسليم', desc: 'يرتب حسب التاريخ والساعة الأقرب للتسليم' },
  { id: 'status', title: 'حسب حالة التنفيذ', desc: 'قيد التنفيذ أولاً ثم المنتظرة ثم المكتملة' },
];

function resizeLogoFileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('تعذّر قراءة ملف الصورة'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('الملف المحدد ليس صورة صالحة'));
      img.onload = () => {
        const size = 240;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.clearRect(0, 0, size, size);
        const scale = Math.min(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        resolve(canvas.toDataURL('image/png', 0.9));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export function SettingsView({
  db,
  onUpdateSettings,
  onRestoreDB,
  onClearAllData,
  onRequestConfirm,
  onNotify,
}: SettingsViewProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const [appNameDraft, setAppNameDraft] = useState(db.settings.appName || 'مصطفى ماجك');
  const [appSubDraft, setAppSubDraft] = useState(db.settings.appSubtitle || '');
  const [shopPhoneDraft, setShopPhoneDraft] = useState(db.settings.shopPhone || '');
  const [shopAddressDraft, setShopAddressDraft] = useState(db.settings.shopAddress || '');
  const [pinDraft, setPinDraft] = useState(db.settings.pinCode || '');
  const [snapshots, setSnapshots] = useState<DailySnapshot[]>(() => loadDailySnapshots());
  const [downloadingBuildZip, setDownloadingBuildZip] = useState(false);
  const [downloadingDeb, setDownloadingDeb] = useState(false);
  const [transferModalOpen, setTransferModalOpen] = useState(false);
  const [transferPinInput, setTransferPinInput] = useState('');
  const [transferPinError, setTransferPinError] = useState('');
  const [desktopInfo, setDesktopInfo] = useState<{
    locked: boolean;
    transferLocked?: boolean;
    licensed: boolean;
    machineId: string;
  } | null>(null);

  useEffect(() => {
    if (window.desktopBridge?.getLicenseStatus) {
      window.desktopBridge
        .getLicenseStatus()
        .then((res) => setDesktopInfo(res))
        .catch(() => {});
    }
  }, []);

  const handleSaveBrandAndInfo = () => {
    const name = appNameDraft.trim() || 'مصطفى ماجك';
    onUpdateSettings({
      appName: name,
      appSubtitle: appSubDraft.trim() || 'محل الألعاب السحرية والخدع والمقالب',
      shopPhone: shopPhoneDraft.trim(),
      shopAddress: shopAddressDraft.trim(),
    });
    onNotify('success', `تم حفظ اسم المحل «${name}» وبيانات الفواتير بنجاح`);
  };

  const handleLogoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await resizeLogoFileToDataUrl(file);
      onUpdateSettings({ customLogo: dataUrl });
      onNotify('success', 'تم تحديث شعار المحل بنجاح وسيظهر في الهيدر وأنيميشن البداية والتقارير');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'فشل رفع صورة الشعار');
    }
  };

  const handleSavePin = () => {
    const clean = pinDraft.trim();
    if (clean && (clean.length < 4 || !/^\d+$/.test(clean))) {
      onNotify('error', 'الرقم السري يجب أن يكون 4 أرقام على الأقل (أو اتركه فارغاً لإلغاء القفل)');
      return;
    }
    onUpdateSettings({ pinCode: clean });
    onNotify(
      'success',
      clean ? 'تم تفعيل قفل الشاشة برقم سري بنجاح' : 'تم إلغاء قفل الشاشة'
    );
  };

  const handleDownloadBackup = async () => {
    try {
      const res = await downloadBackupJSON(db);
      onNotify(
        'success',
        res.usedPicker
          ? `تم حفظ النسخة الاحتياطية "${res.filename}" بنجاح.`
          : `تم تنزيل "${res.filename}" بنجاح — احتفظ به لاستعادته على أي جهاز.`
      );
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      onNotify('error', 'تعذّر إنشاء ملف النسخة الاحتياطية');
    }
  };

  const handleSaveToFolder = async () => {
    try {
      const pathStr = await saveBackupToPickedFolder(db);
      onNotify('success', `تم حفظ نسخة قاعدة البيانات داخل المجلد: ${pathStr}`);
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') return;
      onNotify('error', err instanceof Error ? err.message : 'تعذّر الكتابة إلى المجلد المحدد');
    }
  };

  const handleTakeDailySnapshotNow = () => {
    const list = saveDailySnapshot(db);
    setSnapshots(list);
    onUpdateSettings({ lastAutoBackupDate: list[0]?.date || db.settings.lastAutoBackupDate });
    onNotify('success', 'تم حفظ لقطة يومية كاملة في الذاكرة المحلية بنجاح');
  };

  const handleRestoreSnapshot = (snap: DailySnapshot) => {
    onRequestConfirm(
      'استعادة لقطة يومية',
      `هل تريد استعادة قاعدة البيانات المحفوظة بتاريخ ${snap.date} (الساعة ${snap.savedAt})؟`,
      () => {
        try {
          const parsed = parseAndValidateBackupJSON(snap.payloadJson);
          onRestoreDB(parsed);
          onNotify('success', `تمت استعادة نسخة يوم ${snap.date} بنجاح`);
        } catch {
          onNotify('error', 'تعذّر استعادة هذه اللقطة');
        }
      }
    );
  };

  const handleRestoreFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const validated = parseAndValidateBackupJSON(text);
      onRequestConfirm(
        'استرجاع نسخة احتياطية كاملة',
        `سيتم استرجاع جميع الطلبات والمنتجات والألوان والشعار والثيم من الملف "${file.name}". هل تريد المتابعة؟`,
        () => {
          onRestoreDB(validated);
          setAppNameDraft(validated.settings.appName || 'مصطفى ماجك');
          setAppSubDraft(validated.settings.appSubtitle || '');
          setPinDraft(validated.settings.pinCode || '');
          setShopPhoneDraft(validated.settings.shopPhone || '');
          setShopAddressDraft(validated.settings.shopAddress || '');
          onNotify('success', 'تم استرجاع قاعدة البيانات والهوية بالكامل بنجاح');
        }
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'فشل قراءة ملف النسخة الاحتياطية');
    }
  };

  const handleClearAll = () => {
    onRequestConfirm(
      'مسح كل البيانات',
      'تحذير: سيتم مسح جميع الطلبات والمنتجات والموردين والسجلات نهائياً. يُنصح بتنزيل نسخة احتياطية أولاً. هل أنت متأكد؟',
      () => {
        onClearAllData();
        onNotify('success', 'تم مسح كل البيانات وإعادة التهيئة');
      }
    );
  };

  const triggerFileDownload = async (url: string, filename: string, successText: string) => {
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error('File not found');
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);
    onNotify('success', successText);
  };

  const handleDownloadDeb = async () => {
    setDownloadingDeb(true);
    try {
      await triggerFileDownload(
        '/downloads/MostafaMagic-1.0.0-amd64.deb',
        'MostafaMagic-1.0.0-amd64.deb',
        'تم تحميل ملف تثبيت أوبونتو لينكس (MostafaMagic-1.0.0-amd64.deb) بنجاح'
      );
    } catch {
      onNotify('error', 'تعذّر تحميل نسخة أوبونتو لينكس حالياً');
    } finally {
      setDownloadingDeb(false);
    }
  };

  const handleDownloadBuildZip = async () => {
    setDownloadingBuildZip(true);
    try {
      await triggerFileDownload(
        '/downloads/mostafamagic-desktop.zip',
        'mostafamagic-desktop.zip',
        'تم تحميل حزمة ويندوز بنجاح — فك الضغط واضغط مرتين على build-setup-exe.bat لاستخراج MostafaMagic-Setup-1.0.0.exe'
      );
    } catch {
      onNotify('error', 'تعذّر تحميل حزمة بناء ويندوز حالياً');
    } finally {
      setDownloadingBuildZip(false);
    }
  };

  const isTransferLocked = Boolean(
    desktopInfo ? desktopInfo.transferLocked : db.settings.transferLockEnabled
  );

  const handleOpenTransferLockModal = () => {
    setTransferPinInput('');
    setTransferPinError('');
    setTransferModalOpen(true);
  };

  const handleConfirmTransferLock = async (e: FormEvent) => {
    e.preventDefault();
    const pin = transferPinInput.trim();
    if (pin !== '2845') {
      setTransferPinError('كلمة السر غير صحيحة');
      return;
    }

    if (window.desktopBridge?.enableTransferLock && window.desktopBridge?.disableTransferLock) {
      const res = isTransferLocked
        ? await window.desktopBridge.disableTransferLock(pin)
        : await window.desktopBridge.enableTransferLock(pin);

      if (!res.ok) {
        setTransferPinError(res.message);
        return;
      }
      setDesktopInfo((prev) =>
        prev
          ? { ...prev, transferLocked: !isTransferLocked, machineId: res.machineId || prev.machineId }
          : null
      );
      onUpdateSettings({ transferLockEnabled: !isTransferLocked });
      setTransferModalOpen(false);
      onNotify('success', res.message);
      return;
    }

    onUpdateSettings({ transferLockEnabled: !isTransferLocked });
    setTransferModalOpen(false);
    onNotify(
      'success',
      !isTransferLocked
        ? 'تم تفعيل «منع النقل» — عند التشغيل كبرنامج كمبيوتر سيتم قفل النسخة على هذا الجهاز فقط'
        : 'تم إلغاء تفعيل منع النقل'
    );
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl sm:text-2xl font-extrabold">الإعدادات والتخصيص والنسخ الاحتياطي</h1>
        <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
          تغيير اسم وشعار مصطفى ماجك · 5 طرق عرض للداشبورد · ترتيب المهام · 10 ثيمات · تحميل نسخ الكمبيوتر · نسخ احتياطي
        </p>
      </div>

      {/* 1. Shop Brand Identity & Logo Upload */}
      <section
        className="theme-card rounded-xl border p-5 space-y-4"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <Building2 className="w-5 h-5" style={{ color: 'var(--primary)' }} />
          <h2 className="text-base sm:text-lg font-bold">هوية المحل وتخصيص الاسم واللوجو</h2>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
          <div className="lg:col-span-4 flex items-center gap-4">
            <img
              src={getActiveLogo(db.settings.customLogo)}
              alt="شعار المحل"
              className="w-20 h-20 rounded-2xl object-cover border-2 shrink-0"
              style={{ borderColor: 'var(--primary)' }}
            />
            <div className="space-y-2">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-slate-950 cursor-pointer hover:brightness-110"
                  style={{ backgroundColor: 'var(--primary)' }}
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  <span>تغيير اللوجو</span>
                </button>
                {db.settings.customLogo && (
                  <button
                    type="button"
                    onClick={() => {
                      onUpdateSettings({ customLogo: '' });
                      onNotify('success', 'تمت استعادة الشعار الافتراضي لمصطفى ماجك');
                    }}
                    className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs border hover:bg-white/5 cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>الافتراضي</span>
                  </button>
                )}
              </div>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                onChange={handleLogoUpload}
                className="hidden"
              />
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                ارفع شعار المحل (PNG/JPG) وسيظهر تلقائياً في أنيميشن السحر والقائمة والطباعة والنسخ الاحتياطي.
              </p>
            </div>
          </div>

          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                اسم البرنامج / المحل
              </label>
              <input
                type="text"
                value={appNameDraft}
                onChange={(e) => setAppNameDraft(e.target.value)}
                placeholder="مثال: مصطفى ماجك"
                className="w-full px-3 py-2 rounded-lg border text-sm font-bold"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                الوصف الفرعي (يظهر تحت الاسم وفي الفاتورة)
              </label>
              <input
                type="text"
                value={appSubDraft}
                onChange={(e) => setAppSubDraft(e.target.value)}
                placeholder="محل الألعاب السحرية والخدع والمقالب"
                className="w-full px-3 py-2 rounded-lg border text-sm"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                هاتف المحل (يظهر بالإيصال)
              </label>
              <input
                type="text"
                value={shopPhoneDraft}
                onChange={(e) => setShopPhoneDraft(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border text-sm font-mono-num"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                عنوان المحل
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={shopAddressDraft}
                  onChange={(e) => setShopAddressDraft(e.target.value)}
                  className="flex-1 px-3 py-2 rounded-lg border text-sm"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                />
                <button
                  type="button"
                  onClick={handleSaveBrandAndInfo}
                  className="px-4 py-2 rounded-lg text-xs sm:text-sm font-bold text-slate-950 cursor-pointer hover:brightness-110 shrink-0"
                  style={{ backgroundColor: 'var(--primary)' }}
                >
                  حفظ الهوية
                </button>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. 5 Dashboard Layout Styles */}
      <section
        className="theme-card rounded-xl border p-5 space-y-4"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <LayoutGrid className="w-5 h-5" style={{ color: 'var(--primary)' }} />
          <h2 className="text-base sm:text-lg font-bold">
            شكل الصفحة الرئيسية ولوحة التحكم (5 أنماط عرض مختلفة)
          </h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {DASHBOARD_STYLES.map((st) => {
            const active = (db.settings.dashboardStyle || 'classic') === st.id;
            return (
              <button
                key={st.id}
                type="button"
                onClick={() => {
                  onUpdateSettings({ dashboardStyle: st.id });
                  onNotify('success', `تم تغيير تخطيط الرئيسية إلى: ${st.title}`);
                }}
                className={`text-right rounded-xl border p-3.5 transition-all cursor-pointer ${
                  active ? 'ring-2' : 'hover:bg-white/5'
                }`}
                style={{
                  backgroundColor: active ? 'var(--bg-panel-alt)' : 'var(--bg-input)',
                  borderColor: active ? 'var(--primary)' : 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-xs sm:text-sm font-extrabold">{st.title}</span>
                  {active && (
                    <span className="text-[10px] font-bold" style={{ color: 'var(--primary)' }}>
                      نشط
                    </span>
                  )}
                </div>
                <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                  {st.desc}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Task Sorting Mode */}
      <section
        className="theme-card rounded-xl border p-5 space-y-4"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <ListOrdered className="w-5 h-5" style={{ color: 'var(--primary)' }} />
          <h2 className="text-base sm:text-lg font-bold">نظام ترتيب المهام والتجهيز</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {TASK_SORT_MODES.map((m) => {
            const active = (db.settings.taskSortMode || 'manual') === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onUpdateSettings({ taskSortMode: m.id });
                  onNotify('success', `تم ضبط ترتيب المهام على: ${m.title}`);
                }}
                className={`text-right rounded-xl border p-3.5 transition-all cursor-pointer ${
                  active ? 'ring-2' : 'hover:bg-white/5'
                }`}
                style={{
                  backgroundColor: active ? 'var(--bg-panel-alt)' : 'var(--bg-input)',
                  borderColor: active ? 'var(--primary)' : 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-xs sm:text-sm font-bold">{m.title}</span>
                  {active && (
                    <span className="text-[10px] font-bold" style={{ color: 'var(--primary)' }}>
                      مُفعّل
                    </span>
                  )}
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {m.desc}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 4. 10 Themes Selector */}
      <section
        className="theme-card rounded-xl border p-5 space-y-4"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <Palette className="w-5 h-5" style={{ color: 'var(--primary)' }} />
          <h2 className="text-base sm:text-lg font-bold">تصميم الألوان والاستايل العام (10 ثيمات فورية)</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3">
          {THEMES.map((t) => {
            const active = db.settings.theme === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  onUpdateSettings({ theme: t.id });
                  onNotify('success', `تم تفعيل ثيم "${t.name}"`);
                }}
                className={`text-right rounded-xl border p-3.5 transition-all cursor-pointer ${
                  active ? 'ring-2' : 'hover:bg-white/5'
                }`}
                style={{
                  backgroundColor: t.bgSwatch,
                  borderColor: active ? t.swatch : 'var(--border-subtle)',
                  boxShadow: active ? `0 0 18px ${t.swatch}40` : undefined,
                }}
              >
                <div className="flex items-center justify-between mb-2">
                  <span
                    className="w-5 h-5 rounded-full border border-white/25"
                    style={{ backgroundColor: t.swatch }}
                  />
                  {active && (
                    <span className="text-[11px] font-bold" style={{ color: t.swatch }}>
                      مُفعّل
                    </span>
                  )}
                </div>
                <div className="text-sm font-bold text-slate-100">{t.name}</div>
                <div className="text-xs text-slate-400 mt-0.5">{t.desc}</div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 5. 10 Mouse Effects */}
      <section
        className="theme-card rounded-xl border p-5 space-y-4"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center gap-2">
          <MousePointerClick className="w-5 h-5" style={{ color: 'var(--primary)' }} />
          <h2 className="text-base sm:text-lg font-bold">تأثيرات حركة الماوس (10 أنيميشنات تفاعلية)</h2>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {MOUSE_EFFECTS.map((m) => {
            const active = db.settings.mouseEffect === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  onUpdateSettings({ mouseEffect: m.id });
                  onNotify('success', `تم اختيار تأثير الماوس: ${m.label}`);
                }}
                className="text-right rounded-xl border p-3 transition-all cursor-pointer hover:bg-white/5"
                style={{
                  backgroundColor: active ? 'var(--bg-panel-alt)' : 'var(--bg-input)',
                  borderColor: active ? 'var(--primary)' : 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between">
                  <span className="text-sm font-bold">{m.label}</span>
                  {active && (
                    <span className="text-[11px] font-bold" style={{ color: 'var(--primary)' }}>
                      نشط
                    </span>
                  )}
                </div>
                <div className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  {m.desc}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 6. Security PIN, Animations & Desktop Hardware Protection */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <section
          className="theme-card rounded-xl border p-5 space-y-4"
          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <Lock className="w-5 h-5 text-amber-400" />
            <h2 className="text-base sm:text-lg font-bold">قفل الشاشة وحماية النسخة</h2>
          </div>

          <div className="space-y-2.5">
            <label className="block text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              قفل النظام برقم سري (PIN) عند التشغيل
            </label>
            <div className="flex items-center gap-2">
              <input
                type="password"
                inputMode="numeric"
                value={pinDraft}
                onChange={(e) => setPinDraft(e.target.value)}
                placeholder="أدخل 4 أرقام أو اتركه فارغاً لإلغاء القفل"
                className="flex-1 px-3 py-2 rounded-lg border text-sm font-mono-num"
                style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
              />
              <button
                type="button"
                onClick={handleSavePin}
                className="px-4 py-2 rounded-lg text-xs sm:text-sm font-bold text-slate-950 bg-amber-400 hover:bg-amber-300 cursor-pointer whitespace-nowrap"
              >
                حفظ القفل
              </button>
            </div>
          </div>

          <div
            className="rounded-xl border p-4 space-y-3"
            style={{
              backgroundColor: 'var(--bg-input)',
              borderColor: isTransferLocked ? '#10b981' : 'var(--border-subtle)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-bold text-emerald-400">
                <ShieldCheck className="w-4 h-4" />
                <span>منع نقل البرنامج وحماية السورس كود</span>
              </div>
              <span
                className={`text-[11px] font-bold px-2 py-0.5 rounded-md ${
                  isTransferLocked
                    ? 'bg-emerald-500/20 text-emerald-300'
                    : 'bg-amber-500/15 text-amber-300'
                }`}
              >
                {isTransferLocked ? 'مُفعّل — مقفول على هذا الجهاز' : 'غير مُفعّل بعد'}
              </span>
            </div>

            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              {isTransferLocked
                ? `تم قفل هذه النسخة على هذا الجهاز فقط${desktopInfo ? ` (${desktopInfo.machineId})` : ''}، ولن تعمل إذا نُسخ مجلدها إلى أي جهاز آخر.`
                : 'بعد تثبيت البرنامج على جهاز المحل، اضغط زر «منع نقل» وأدخل الرمز السري لقفل البرنامج على هذا الجهاز فقط ومنع نسخه لأي كمبيوتر آخر.'}
            </p>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleOpenTransferLockModal}
                className={`flex items-center gap-2 px-4 py-2 rounded-lg text-xs font-extrabold cursor-pointer transition-colors ${
                  isTransferLocked
                    ? 'border border-rose-500/40 text-rose-300 hover:bg-rose-500/15'
                    : 'text-slate-950 bg-emerald-400 hover:bg-emerald-300'
                }`}
              >
                <Lock className="w-4 h-4" />
                <span>{isTransferLocked ? 'إلغاء منع النقل (برمز)' : 'منع نقل البرنامج الآن'}</span>
              </button>
            </div>
          </div>

          {/* Direct Desktop Installers */}
          {!desktopInfo && (
            <div
              className="rounded-xl border p-4 space-y-3"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center gap-2 text-xs font-extrabold" style={{ color: 'var(--primary)' }}>
                <Monitor className="w-4 h-4" />
                <span>نسخ الكمبيوتر والتثبيت (لينكس أوبونتو + ويندوز)</span>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <button
                  type="button"
                  onClick={handleDownloadDeb}
                  disabled={downloadingDeb}
                  className="flex-1 flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-extrabold text-slate-950 bg-emerald-400 hover:bg-emerald-300 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {downloadingDeb
                      ? 'جاري تحميل .deb...'
                      : 'تحميل نسخة أوبونتو لينكس (.deb)'}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={handleDownloadBuildZip}
                  disabled={downloadingBuildZip}
                  className="flex-1 flex items-center justify-center gap-2 px-3.5 py-2.5 rounded-lg text-xs font-bold text-slate-950 bg-sky-400 hover:bg-sky-300 transition-colors cursor-pointer disabled:opacity-60"
                >
                  <Download className="w-4 h-4" />
                  <span>
                    {downloadingBuildZip
                      ? 'جاري تحميل الحزمة...'
                      : 'تحميل حزمة ويندوز (.exe بضغطة واحدة)'}
                  </span>
                </button>
              </div>

              <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                ملف أوبونتو <span className="font-mono-num">MostafaMagic-1.0.0-amd64.deb</span> مبني وجاهز للتثبيت المباشر.
                أما ملف <span className="font-mono-num">.exe</span> فلا يمكن توليده داخل سيرفر لينكس السحابي، لذلك جهزنا لك حزمة ويندوز بها ملف <span className="font-mono-num">build-setup-exe.bat</span> لبناء <span className="font-mono-num">MostafaMagic-Setup-1.0.0.exe</span> بضغطة واحدة على أي جهاز ويندوز.
              </p>
            </div>
          )}
        </section>

        <section
          className="theme-card rounded-xl border p-5 space-y-3"
          style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2">
            <Sparkles className="w-5 h-5" style={{ color: 'var(--primary)' }} />
            <h2 className="text-base sm:text-lg font-bold">خيارات الأنيميشن والطباعة والنسخ التلقائي</h2>
          </div>

          <label
            className="flex items-center justify-between gap-4 p-3 rounded-xl border cursor-pointer"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <div className="text-sm font-bold">تشغيل الأنيميشن العام</div>
              <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                تفعيل الحركات التفاعلية والانتقالات وشاشة البداية
              </div>
            </div>
            <input
              type="checkbox"
              checked={db.settings.animationsEnabled}
              onChange={(e) => onUpdateSettings({ animationsEnabled: e.target.checked })}
              className="w-5 h-5 accent-cyan-400 cursor-pointer"
            />
          </label>

          <label
            className="flex items-center justify-between gap-4 p-3 rounded-xl border cursor-pointer"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-2">
              <Printer className="w-4 h-4 text-cyan-400 shrink-0" />
              <div>
                <div className="text-sm font-bold">العلامة المائية في الفواتير والتقارير</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  إظهار شعار واسم محلك خلف صفحات الطباعة A4 و A5
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={db.settings.printWatermark}
              onChange={(e) => onUpdateSettings({ printWatermark: e.target.checked })}
              className="w-5 h-5 accent-cyan-400 cursor-pointer"
            />
          </label>

          <label
            className="flex items-center justify-between gap-4 p-3 rounded-xl border cursor-pointer"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-2">
              <CalendarCheck2 className="w-4 h-4 text-emerald-400 shrink-0" />
              <div>
                <div className="text-sm font-bold">حفظ لقطة احتياطية يومية تلقائياً</div>
                <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  يحتفظ بنسخ آخر 7 أيام لاستعادتها فوراً عند الحاجة
                </div>
              </div>
            </div>
            <input
              type="checkbox"
              checked={db.settings.autoDailyBackup}
              onChange={(e) => onUpdateSettings({ autoDailyBackup: e.target.checked })}
              className="w-5 h-5 accent-emerald-400 cursor-pointer"
            />
          </label>
        </section>
      </div>

      {/* 7. Local Daily Snapshots + Folder Export + Full JSON Restore */}
      <section
        className="theme-card rounded-xl border p-5 space-y-4"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        <div>
          <h2 className="text-base sm:text-lg font-bold">
            إدارة قاعدة البيانات والنسخ الاحتياطي (محلي + مجلد سحابي / Drive Desktop)
          </h2>
          <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
            تُحفظ كل بيانات محل مصطفى ماجك أولاً بأول تلقائياً. يمكنك تنزيل نسخة JSON أو حفظها في مجلد محلي أو فلاشة واسترجاع كل شيء في أي وقت.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={handleDownloadBackup}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>تنزيل نسخة احتياطية كاملة (JSON)</span>
          </button>

          <button
            type="button"
            onClick={handleSaveToFolder}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/15 transition-colors cursor-pointer"
          >
            <FolderSync className="w-4 h-4" />
            <span>حفظ في مجلد محلي / Drive Desktop</span>
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-slate-950 transition-colors cursor-pointer hover:brightness-110"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <Upload className="w-4 h-4" />
            <span>استرجاع من ملف نسخة</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            onChange={handleRestoreFileChange}
            className="hidden"
          />

          <button
            type="button"
            onClick={handleTakeDailySnapshotNow}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-semibold border hover:bg-white/5 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <CalendarCheck2 className="w-4 h-4 text-cyan-400" />
            <span>أخذ لقطة اليوم الآن</span>
          </button>

          <button
            type="button"
            onClick={handleClearAll}
            className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-bold text-white bg-rose-600 hover:bg-rose-500 transition-colors cursor-pointer mr-auto"
          >
            <Trash2 className="w-4 h-4" />
            <span>مسح كل البيانات</span>
          </button>
        </div>

        {/* Last 7 Days Local Auto Snapshots */}
        {snapshots.length > 0 && (
          <div className="pt-3 border-t space-y-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
              النسخ التلقائية اليومية المحفوظة (آخر 7 أيام):
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {snapshots.map((snap) => (
                <div
                  key={snap.id}
                  className="rounded-xl border p-3 flex items-center justify-between gap-2 text-xs"
                  style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
                >
                  <div>
                    <div className="font-bold font-mono-num">
                      {snap.date} <span className="opacity-70">({snap.savedAt})</span>
                    </div>
                    <div style={{ color: 'var(--text-muted)' }}>
                      {snap.ordersCount} طلبية · دخل {formatMoney(snap.incomeTotal)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRestoreSnapshot(snap)}
                    className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 hover:bg-cyan-500/30 cursor-pointer shrink-0"
                  >
                    استعادة
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>
      {/* Transfer Lock Password Modal */}
      {transferModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <form
            onSubmit={handleConfirmTransferLock}
            className="w-full max-w-xs rounded-2xl border p-6 text-center shadow-2xl space-y-4 animate-[elgeniusFadeUp_0.2s_ease-out]"
            style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-bold text-sm">
                <ShieldCheck className="w-4 h-4 text-emerald-400" />
                <span>{isTransferLocked ? 'إلغاء قفل منع النقل' : 'تفعيل منع نقل البرنامج'}</span>
              </div>
              <button
                type="button"
                onClick={() => setTransferModalOpen(false)}
                className="p-1 rounded-lg hover:bg-white/10 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              {isTransferLocked
                ? 'أدخل الرمز السري لفك قفل منع النقل على هذا الجهاز.'
                : 'أدخل الرمز السري لقفل البرنامج على هذا الجهاز ومنع تشغيله في حالة نقله لأي جهاز آخر.'}
            </p>
            <input
              type="password"
              inputMode="numeric"
              autoFocus
              value={transferPinInput}
              onChange={(e) => {
                setTransferPinInput(e.target.value);
                setTransferPinError('');
              }}
              placeholder="أدخل الرمز السري"
              className="w-full px-4 py-2.5 rounded-xl border text-center text-lg font-mono-num tracking-widest"
              style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
            />
            {transferPinError && (
              <div className="text-xs font-semibold text-rose-400">{transferPinError}</div>
            )}
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl font-bold text-slate-950 bg-emerald-400 hover:bg-emerald-300 cursor-pointer"
            >
              {isTransferLocked ? 'فك القفل' : 'تأكيد منع النقل'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
