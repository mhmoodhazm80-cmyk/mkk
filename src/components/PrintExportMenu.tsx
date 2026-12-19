import { useEffect, useRef, useState } from 'react';
import { ChevronDown, FileSpreadsheet, FileText, Printer } from 'lucide-react';
import {
  exportToExcelCSV,
  exportToWordDoc,
  printA4Report,
  type ExportPayload,
} from '../utils/printExport';

interface PrintExportMenuProps {
  getPayload: () => ExportPayload;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

export function PrintExportMenu({ getPayload, onNotify }: PrintExportMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const handlePrint = () => {
    setOpen(false);
    printA4Report(getPayload());
    onNotify('success', 'تم تجهيز تقرير الطباعة الاحترافي A4');
  };

  const handleExcel = () => {
    setOpen(false);
    exportToExcelCSV(getPayload());
    onNotify('success', 'تم تصدير ملف Excel (CSV UTF-8) بنجاح');
  };

  const handleWord = () => {
    setOpen(false);
    exportToWordDoc(getPayload());
    onNotify('success', 'تم تصدير ملف Word (.doc) بنجاح');
  };

  const handlePDF = () => {
    setOpen(false);
    printA4Report(getPayload());
    onNotify(
      'success',
      'اختر "Save as PDF / حفظ كـ PDF" من نافذة الطباعة لحفظ التقرير'
    );
  };

  return (
    <div ref={containerRef} className="relative inline-block">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs sm:text-sm font-semibold border transition-all whitespace-nowrap shrink-0 cursor-pointer hover:brightness-110"
        style={{
          backgroundColor: 'var(--bg-panel-alt)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-main)',
        }}
      >
        <Printer className="w-4 h-4 text-cyan-400" />
        <span>طباعة / تصدير</span>
        <ChevronDown className="w-3.5 h-3.5 opacity-80" />
      </button>

      {open && (
        <div
          className="absolute left-0 mt-2 w-52 rounded-xl border shadow-2xl z-40 overflow-hidden"
          style={{
            backgroundColor: 'var(--bg-panel)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={handlePrint}
            className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-right hover:bg-white/10 transition-colors cursor-pointer"
          >
            <Printer className="w-4 h-4 text-cyan-400 shrink-0" />
            <span>طباعة على ورق (A4)</span>
          </button>
          <button
            type="button"
            onClick={handleExcel}
            className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-right hover:bg-white/10 transition-colors cursor-pointer"
          >
            <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />
            <span>تصدير Excel (.csv)</span>
          </button>
          <button
            type="button"
            onClick={handleWord}
            className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-right hover:bg-white/10 transition-colors cursor-pointer"
          >
            <FileText className="w-4 h-4 text-sky-400 shrink-0" />
            <span>تصدير Word (.doc)</span>
          </button>
          <button
            type="button"
            onClick={handlePDF}
            className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-right hover:bg-white/10 transition-colors cursor-pointer"
          >
            <FileText className="w-4 h-4 text-rose-400 shrink-0" />
            <span>تصدير PDF</span>
          </button>
        </div>
      )}
    </div>
  );
}
