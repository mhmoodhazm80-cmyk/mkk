import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type ClipboardEvent,
  type DragEvent,
  type KeyboardEvent,
} from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  ArrowDownUp,
  Bold,
  ChevronLeft,
  ChevronRight,
  Columns3,
  CopyPlus,
  Eraser,
  FileSpreadsheet,
  GripVertical,
  Palette,
  Pencil,
  Plus,
  Search,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import type {
  CellStyle,
  InventoryColumn,
  InventoryRow,
  InventorySheet,
  ScratchCell,
} from '../types/elgenius';
import { todayISO, uid } from '../utils/storage';
import { PrintExportMenu } from './PrintExportMenu';

interface InventoryViewProps {
  sheets: InventorySheet[];
  activeSheetId: string;
  scratchCells: ScratchCell[];
  watermark: boolean;
  appName?: string;
  appSubtitle?: string;
  customLogo?: string;
  onSaveSheets: (sheets: InventorySheet[], nextActiveId?: string) => void;
  onSaveScratchCells: (cells: ScratchCell[]) => void;
  onRequestConfirm: (title: string, message: string, onConfirm: () => void) => void;
  onNotify: (type: 'success' | 'error', text: string) => void;
}

const TEXT_COLORS = [
  { label: 'افتراضي', value: '' },
  { label: 'سماوي', value: '#38bdf8' },
  { label: 'أخضر', value: '#34d399' },
  { label: 'أحمر', value: '#f87171' },
  { label: 'ذهبي', value: '#fbbf24' },
  { label: 'بنفسجي', value: '#c084fc' },
  { label: 'أبيض', value: '#ffffff' },
];

const BG_COLORS = [
  { label: 'شفاف', value: '' },
  { label: 'سماوي داكن', value: '#0c2d48' },
  { label: 'أخضر داكن', value: '#0a2e25' },
  { label: 'أحمر داكن', value: '#3b1219' },
  { label: 'ذهبي داكن', value: '#33250c' },
  { label: 'بنفسجي داكن', value: '#261742' },
];

type DragPayload =
  | { kind: 'row'; rowId: string }
  | { kind: 'cell'; rowId: string; colId: string }
  | { kind: 'scratch'; scratchId: string };

function colIndexToLetter(idx: number): string {
  let n = idx;
  let res = '';
  while (n >= 0) {
    res = String.fromCharCode((n % 26) + 65) + res;
    n = Math.floor(n / 26) - 1;
  }
  return res;
}

/**
 * Safely parses numeric values from mixed text (e.g. "12", "5 قطع" -> 5) or pure numbers.
 * Never prevents typing letters or words in any cell!
 */
function parseFlexibleNumber(raw: string): number {
  const s = String(raw || '').trim();
  if (!s) return 0;
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s);
  const leading = s.match(/^-?\d+(\.\d+)?/);
  return leading ? Number(leading[0]) : 0;
}

/**
 * Evaluates simple Excel-like formulas starting with '=' without eval().
 * Supports =SUM(col_or_letter), =AVG(...), =COUNT(...), or arithmetic like =12*350+100 or =A1+B1.
 */
function evaluateCellDisplay(
  raw: string,
  rowIndex: number,
  rows: InventoryRow[],
  columns: InventoryColumn[]
): string {
  const s = String(raw ?? '');
  if (!s.startsWith('=')) return s;
  const expr = s.slice(1).trim();
  if (!expr) return s;

  const upper = expr.toUpperCase();

  // Handle SUM(B) or SUM(الكمية) or SUM(qty)
  const aggMatch = upper.match(/^(SUM|AVG|COUNT)\(([^)]+)\)$/);
  if (aggMatch) {
    const fn = aggMatch[1];
    const target = expr.slice(fn.length + 1, -1).trim();
    const colByLetter = columns.find(
      (_, idx) => colIndexToLetter(idx) === target.toUpperCase()
    );
    const colByName = columns.find(
      (c) =>
        c.id.toLowerCase() === target.toLowerCase() ||
        c.label.trim().toLowerCase() === target.toLowerCase()
    );
    const col = colByLetter || colByName;
    if (!col) return '#REF!';
    const vals = rows.map((r, rIdx) => {
      const cellVal = r.cells[col.id] || '';
      if (cellVal.startsWith('=') && rIdx !== rowIndex) {
        return parseFlexibleNumber(evaluateCellDisplay(cellVal, rIdx, rows, columns));
      }
      return parseFlexibleNumber(cellVal);
    });
    if (fn === 'COUNT') {
      return String(rows.filter((r) => String(r.cells[col.id] || '').trim() !== '').length);
    }
    const total = vals.reduce((a, b) => a + b, 0);
    if (fn === 'AVG') {
      return rows.length ? (total / rows.length).toFixed(2).replace(/\.00$/, '') : '0';
    }
    return String(Number(total.toFixed(2)));
  }

  // Replace A1, B2 cell references
  let resolved = expr.replace(/\b([A-Za-z]+)(\d+)\b/g, (_, colLetters, rowNumStr) => {
    const rIdx = parseInt(rowNumStr, 10) - 1;
    const cIdx = columns.findIndex(
      (__, i) => colIndexToLetter(i) === String(colLetters).toUpperCase()
    );
    if (rIdx < 0 || rIdx >= rows.length || cIdx < 0 || rIdx === rowIndex) return '0';
    return String(parseFlexibleNumber(rows[rIdx].cells[columns[cIdx].id] || '0'));
  });

  // Allow safe arithmetic only: digits, +, -, *, /, (, ), ., whitespace
  resolved = resolved.replace(/\s+/g, '');
  if (!/^[0-9+\-*/().]+$/.test(resolved)) return s;

  try {
    const tokens = resolved.match(/(\d+(?:\.\d+)?|[+\-*/()])/g);
    if (!tokens) return s;
    let pos = 0;
    const parseExpr = (): number => {
      let left = parseTerm();
      while (tokens[pos] === '+' || tokens[pos] === '-') {
        const op = tokens[pos++];
        const right = parseTerm();
        left = op === '+' ? left + right : left - right;
      }
      return left;
    };
    const parseTerm = (): number => {
      let left = parseFactor();
      while (tokens[pos] === '*' || tokens[pos] === '/') {
        const op = tokens[pos++];
        const right = parseFactor();
        left = op === '*' ? left * right : right === 0 ? NaN : left / right;
      }
      return left;
    };
    const parseFactor = (): number => {
      const tok = tokens[pos];
      if (tok === '(') {
        pos++;
        const val = parseExpr();
        if (tokens[pos] === ')') pos++;
        return val;
      }
      if (tok === '-') {
        pos++;
        return -parseFactor();
      }
      pos++;
      return Number(tok);
    };
    const out = parseExpr();
    if (!Number.isFinite(out)) return '#ERR';
    return String(Number(out.toFixed(2)));
  } catch {
    return '#ERR';
  }
}

export function InventoryView({
  sheets,
  activeSheetId,
  scratchCells,
  watermark,
  appName,
  appSubtitle,
  customLogo,
  onSaveSheets,
  onSaveScratchCells,
  onRequestConfirm,
  onNotify,
}: InventoryViewProps) {
  const activeSheet = useMemo(
    () => sheets.find((s) => s.id === activeSheetId) || sheets[0],
    [sheets, activeSheetId]
  );

  const rows = activeSheet?.rows || [];
  const columns = activeSheet?.columns || [];

  const [search, setSearch] = useState('');
  const [selectedCell, setSelectedCell] = useState<{
    rowId: string;
    colId: string;
  } | null>(null);
  const [editingFormulaCell, setEditingFormulaCell] = useState<{
    rowId: string;
    colId: string;
  } | null>(null);

  const [newColName, setNewColName] = useState('');
  const [showAddCol, setShowAddCol] = useState(false);
  const [renamingColId, setRenamingColId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [renamingSheetId, setRenamingSheetId] = useState<string | null>(null);
  const [sheetRenameVal, setSheetRenameVal] = useState('');
  const [sortState, setSortState] = useState<{
    colId: string;
    dir: 'asc' | 'desc';
  } | null>(null);
  const [dragData, setDragData] = useState<DragPayload | null>(null);

  // Undo history stack (per session)
  const [undoStack, setUndoStack] = useState<InventorySheet[][]>([]);
  const cellInputRefs = useRef<Record<string, HTMLInputElement | null>>({});

  const commitSheets = useCallback(
    (nextSheets: InventorySheet[], nextActiveId?: string, pushUndo = true) => {
      if (pushUndo) {
        setUndoStack((prev) => [...prev.slice(-24), sheets]);
      }
      onSaveSheets(nextSheets, nextActiveId);
    },
    [sheets, onSaveSheets]
  );

  const updateActiveSheet = useCallback(
    (updater: (sheet: InventorySheet) => InventorySheet, pushUndo = true) => {
      if (!activeSheet) return;
      const nextSheets = sheets.map((s) =>
        s.id === activeSheet.id ? updater(s) : s
      );
      commitSheets(nextSheets, undefined, pushUndo);
    },
    [activeSheet, sheets, commitSheets]
  );

  const handleUndo = useCallback(() => {
    setUndoStack((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      onSaveSheets(last);
      onNotify('success', 'تم التراجع عن آخر تعديل');
      return prev.slice(0, -1);
    });
  }, [onSaveSheets, onNotify]);

  // Global Ctrl+Z undo inside inventory
  useEffect(() => {
    const onKeyDown = (e: globalThis.KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        const tag = (document.activeElement as HTMLElement | null)?.tagName;
        if (tag !== 'INPUT' || undoStack.length > 0) {
          // Allow cell undo via stack if available
          if (undoStack.length > 0 && document.activeElement?.closest('[data-excel-grid]')) {
            e.preventDefault();
            handleUndo();
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undoStack.length, handleUndo]);

  const displayedRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    let list = q
      ? rows.filter((row) =>
          columns.some((col) =>
            (row.cells[col.id] || '').toLowerCase().includes(q)
          )
        )
      : [...rows];

    if (sortState) {
      list.sort((a, b) => {
        const va = (a.cells[sortState.colId] || '').trim();
        const vb = (b.cells[sortState.colId] || '').trim();
        const na = Number(va);
        const nb = Number(vb);
        let cmp = 0;
        if (va !== '' && vb !== '' && Number.isFinite(na) && Number.isFinite(nb)) {
          cmp = na - nb;
        } else {
          cmp = va.localeCompare(vb, 'ar');
        }
        return sortState.dir === 'asc' ? cmp : -cmp;
      });
    }
    return list;
  }, [rows, columns, search, sortState]);

  const categoryCounters = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of rows) {
      const cat = (r.cells.category || 'غير مصنف').trim() || 'غير مصنف';
      const qty = Math.max(0, parseFlexibleNumber(r.cells.qty || '0'));
      map.set(cat, (map.get(cat) || 0) + qty);
    }
    return Array.from(map.entries()).map(([category, total]) => ({
      category,
      total,
    }));
  }, [rows]);

  const totalPieces = useMemo(
    () =>
      rows.reduce(
        (sum, r) => sum + Math.max(0, parseFlexibleNumber(r.cells.qty || '0')),
        0
      ),
    [rows]
  );

  // Column totals for the Excel Footer Row
  const columnTotals = useMemo(() => {
    const map: Record<string, { sum: number; count: number; hasNums: boolean }> = {};
    for (const col of columns) {
      let sum = 0;
      let count = 0;
      let hasNums = false;
      rows.forEach((r, rIdx) => {
        const raw = (r.cells[col.id] || '').trim();
        if (raw) count++;
        const evaluated = raw.startsWith('=')
          ? evaluateCellDisplay(raw, rIdx, rows, columns)
          : raw;
        if (/^-?\d+(\.\d+)?/.test(evaluated)) {
          hasNums = true;
          sum += parseFlexibleNumber(evaluated);
        }
      });
      map[col.id] = { sum: Number(sum.toFixed(2)), count, hasNums };
    }
    return map;
  }, [rows, columns]);

  const updateCellValue = (rowId: string, colId: string, value: string, pushUndo = false) => {
    updateActiveSheet(
      (sheet) => ({
        ...sheet,
        rows: sheet.rows.map((r) =>
          r.id === rowId ? { ...r, cells: { ...r.cells, [colId]: value } } : r
        ),
      }),
      pushUndo
    );
  };

  const applyCellStyle = (patch: Partial<CellStyle>, entireRow = false) => {
    if (!selectedCell) {
      onNotify('error', 'اضغط على خلية أولاً لتنسيقها');
      return;
    }
    const { rowId, colId } = selectedCell;
    updateActiveSheet((sheet) => ({
      ...sheet,
      rows: sheet.rows.map((r) => {
        if (r.id !== rowId) return r;
        if (entireRow) {
          const nextStyles = { ...r.styles };
          for (const c of sheet.columns) {
            nextStyles[c.id] = { ...(nextStyles[c.id] || {}), ...patch };
          }
          return { ...r, styles: nextStyles };
        }
        return {
          ...r,
          styles: {
            ...r.styles,
            [colId]: { ...(r.styles[colId] || {}), ...patch },
          },
        };
      }),
    }));
  };

  const clearSelectedFormat = () => {
    if (!selectedCell) return;
    const { rowId, colId } = selectedCell;
    updateActiveSheet((sheet) => ({
      ...sheet,
      rows: sheet.rows.map((r) => {
        if (r.id !== rowId) return r;
        const nextStyles = { ...r.styles };
        delete nextStyles[colId];
        return { ...r, styles: nextStyles };
      }),
    }));
  };

  const activeStyle: CellStyle = useMemo(() => {
    if (!selectedCell) return {};
    const row = rows.find((r) => r.id === selectedCell.rowId);
    return row?.styles[selectedCell.colId] || {};
  }, [selectedCell, rows]);

  const selectedCoord = useMemo(() => {
    if (!selectedCell) return null;
    const rIdx = displayedRows.findIndex((r) => r.id === selectedCell.rowId);
    const cIdx = columns.findIndex((c) => c.id === selectedCell.colId);
    if (rIdx < 0 || cIdx < 0) return null;
    return {
      ref: `${colIndexToLetter(cIdx)}${rIdx + 1}`,
      colLabel: columns[cIdx].label,
      raw: displayedRows[rIdx].cells[selectedCell.colId] || '',
      evaluated: evaluateCellDisplay(
        displayedRows[rIdx].cells[selectedCell.colId] || '',
        rIdx,
        rows,
        columns
      ),
    };
  }, [selectedCell, displayedRows, columns, rows]);

  const focusCell = (rowId: string, colId: string) => {
    setSelectedCell({ rowId, colId });
    setTimeout(() => {
      const el = cellInputRefs.current[`${rowId}:${colId}`];
      if (el) el.focus();
    }, 10);
  };

  const createEmptyRow = (): InventoryRow => {
    const emptyCells: Record<string, string> = {};
    for (const c of columns) emptyCells[c.id] = '';
    return {
      id: uid('inv'),
      cells: emptyCells,
      styles: {},
      date: todayISO(),
      createdAt: Date.now(),
    };
  };

  const handleAddRow = (focusColId?: string) => {
    const newRow = createEmptyRow();
    updateActiveSheet((sheet) => ({
      ...sheet,
      rows: [...sheet.rows, newRow],
    }));
    if (focusColId) {
      focusCell(newRow.id, focusColId);
    }
  };

  const handleDuplicateSelectedRow = () => {
    if (!selectedCell) {
      onNotify('error', 'اضغط على أي خلية في الصف المراد تكراره');
      return;
    }
    const idx = rows.findIndex((r) => r.id === selectedCell.rowId);
    if (idx < 0) return;
    const src = rows[idx];
    const copy: InventoryRow = {
      id: uid('inv'),
      cells: { ...src.cells },
      styles: { ...src.styles },
      date: todayISO(),
      createdAt: Date.now(),
    };
    const nextRows = [...rows];
    nextRows.splice(idx + 1, 0, copy);
    updateActiveSheet((sheet) => ({ ...sheet, rows: nextRows }));
    focusCell(copy.id, selectedCell.colId);
    onNotify('success', 'تم تكرار الصف');
  };

  const handleDeleteRow = (rowId: string) => {
    onRequestConfirm('حذف صف جرد', 'هل تريد حذف هذا الصف من جدول الجرد؟', () => {
      updateActiveSheet((sheet) => ({
        ...sheet,
        rows: sheet.rows.filter((r) => r.id !== rowId),
      }));
      if (selectedCell?.rowId === rowId) setSelectedCell(null);
      onNotify('success', 'تم حذف الصف');
    });
  };

  const handleAddColumn = () => {
    const label = newColName.trim();
    if (!label) {
      onNotify('error', 'أدخل اسم العمود الجديد');
      return;
    }
    const newCol: InventoryColumn = {
      id: uid('col'),
      label,
      type: 'text',
    };
    updateActiveSheet((sheet) => ({
      ...sheet,
      columns: [...sheet.columns, newCol],
    }));
    setNewColName('');
    setShowAddCol(false);
    onNotify('success', `تمت إضافة عمود "${label}"`);
  };

  const handleMoveColumn = (colId: string, dir: 'left' | 'right') => {
    const idx = columns.findIndex((c) => c.id === colId);
    // RTL visual order: index 0 is rightmost, so 'right' = idx - 1, 'left' = idx + 1
    const targetIdx = dir === 'right' ? idx - 1 : idx + 1;
    if (idx < 0 || targetIdx < 0 || targetIdx >= columns.length) return;
    const nextCols = [...columns];
    [nextCols[idx], nextCols[targetIdx]] = [nextCols[targetIdx], nextCols[idx]];
    updateActiveSheet((sheet) => ({ ...sheet, columns: nextCols }));
  };

  const handleCommitRenameColumn = (colId: string) => {
    const label = renameValue.trim();
    if (!label) {
      setRenamingColId(null);
      return;
    }
    updateActiveSheet((sheet) => ({
      ...sheet,
      columns: sheet.columns.map((c) => (c.id === colId ? { ...c, label } : c)),
    }));
    setRenamingColId(null);
    onNotify('success', 'تمت إعادة تسمية العمود');
  };

  const handleDeleteColumn = (col: InventoryColumn) => {
    if (columns.length <= 1) {
      onNotify('error', 'يجب أن يحتوي الجدول على عمود واحد على الأقل');
      return;
    }
    onRequestConfirm(
      'حذف عمود',
      `هل أنت متأكد من حذف عمود "${col.label}" وبياناته؟`,
      () => {
        updateActiveSheet((sheet) => ({
          ...sheet,
          columns: sheet.columns.filter((c) => c.id !== col.id),
        }));
        onNotify('success', 'تم حذف العمود');
      }
    );
  };

  // Multi-Sheet Tabs handlers
  const handleAddSheet = () => {
    const newSheet: InventorySheet = {
      id: uid('sheet'),
      name: `ورقة ${sheets.length + 1}`,
      columns: columns.map((c) => ({ ...c })),
      rows: [createEmptyRow()],
    };
    commitSheets([...sheets, newSheet], newSheet.id);
    onNotify('success', `تم إنشاء ورقة "${newSheet.name}"`);
  };

  const handleDeleteSheet = (sheet: InventorySheet) => {
    if (sheets.length <= 1) {
      onNotify('error', 'لا يمكن حذف الورقة الوحيدة');
      return;
    }
    onRequestConfirm('حذف ورقة جرد', `هل تريد حذف ورقة "${sheet.name}" بالكامل؟`, () => {
      const remaining = sheets.filter((s) => s.id !== sheet.id);
      const nextId = sheet.id === activeSheet.id ? remaining[0].id : activeSheet.id;
      commitSheets(remaining, nextId);
      onNotify('success', 'تم حذف الورقة');
    });
  };

  const handleCommitRenameSheet = (sheetId: string) => {
    const clean = sheetRenameVal.trim();
    setRenamingSheetId(null);
    if (!clean) return;
    commitSheets(
      sheets.map((s) => (s.id === sheetId ? { ...s, name: clean } : s))
    );
  };

  // Keyboard navigation inside grid cells (Excel-style)
  const handleCellKeyDown = (
    e: KeyboardEvent<HTMLInputElement>,
    rIdx: number,
    cIdx: number
  ) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      const nextRow = displayedRows[rIdx + 1];
      if (nextRow) {
        focusCell(nextRow.id, columns[cIdx].id);
      } else {
        handleAddRow(columns[cIdx].id);
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextRow = displayedRows[rIdx + 1];
      if (nextRow) focusCell(nextRow.id, columns[cIdx].id);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevRow = displayedRows[rIdx - 1];
      if (prevRow) focusCell(prevRow.id, columns[cIdx].id);
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const step = e.shiftKey ? -1 : 1;
      const nextCIdx = cIdx + step;
      if (nextCIdx >= 0 && nextCIdx < columns.length) {
        focusCell(displayedRows[rIdx].id, columns[nextCIdx].id);
      } else if (!e.shiftKey && rIdx + 1 < displayedRows.length) {
        focusCell(displayedRows[rIdx + 1].id, columns[0].id);
      } else if (e.shiftKey && rIdx - 1 >= 0) {
        focusCell(displayedRows[rIdx - 1].id, columns[columns.length - 1].id);
      }
    }
  };

  // Paste multi-cell / multi-row TSV straight from real Excel!
  const handleCellPaste = (
    e: ClipboardEvent<HTMLInputElement>,
    startRowIdx: number,
    startColIdx: number
  ) => {
    const text = e.clipboardData.getData('text/plain');
    if (!text || (!text.includes('\t') && !text.includes('\n'))) return;
    e.preventDefault();
    const pastedRows = text
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n')
      .split('\n')
      .filter((line, idx, arr) => idx < arr.length - 1 || line !== '')
      .map((line) => line.split('\t'));

    if (!pastedRows.length) return;

    const nextRows = rows.map((r) => ({ ...r, cells: { ...r.cells } }));
    pastedRows.forEach((vals, rOff) => {
      const targetRow = displayedRows[startRowIdx + rOff];
      let realIdx = targetRow ? nextRows.findIndex((r) => r.id === targetRow.id) : -1;
      if (realIdx < 0) {
        const added = createEmptyRow();
        nextRows.push(added);
        realIdx = nextRows.length - 1;
      }
      vals.forEach((val, cOff) => {
        const col = columns[startColIdx + cOff];
        if (col) {
          nextRows[realIdx].cells[col.id] = val.trim();
        }
      });
    });

    updateActiveSheet((sheet) => ({ ...sheet, rows: nextRows }));
    onNotify('success', `تم لصق ${pastedRows.length} صفاً من الحافظة بنجاح`);
  };

  // Drag & Drop handlers
  const handleDropOnRow = (e: DragEvent<HTMLTableRowElement>, targetRowId: string) => {
    e.preventDefault();
    if (!dragData || dragData.kind !== 'row' || dragData.rowId === targetRowId) {
      return;
    }
    const fromIdx = rows.findIndex((r) => r.id === dragData.rowId);
    const toIdx = rows.findIndex((r) => r.id === targetRowId);
    if (fromIdx < 0 || toIdx < 0) return;

    const next = [...rows];
    const [moved] = next.splice(fromIdx, 1);
    next.splice(toIdx, 0, moved);
    updateActiveSheet((sheet) => ({ ...sheet, rows: next }));
    setDragData(null);
    onNotify('success', 'تم ترتيب الصف بالسحب والإفلات');
  };

  const handleDropOnCell = (
    e: DragEvent<HTMLTableCellElement>,
    targetRowId: string,
    targetColId: string
  ) => {
    e.preventDefault();
    if (!dragData) return;

    if (dragData.kind === 'cell') {
      if (dragData.rowId === targetRowId && dragData.colId === targetColId) return;
      const srcRow = rows.find((r) => r.id === dragData.rowId);
      const dstRow = rows.find((r) => r.id === targetRowId);
      if (!srcRow || !dstRow) return;

      const srcVal = srcRow.cells[dragData.colId] || '';
      const dstVal = dstRow.cells[targetColId] || '';
      const srcStyle = srcRow.styles[dragData.colId] || {};
      const dstStyle = dstRow.styles[targetColId] || {};

      const next = rows.map((r) => {
        if (r.id === dragData.rowId && r.id === targetRowId) {
          return {
            ...r,
            cells: { ...r.cells, [dragData.colId]: dstVal, [targetColId]: srcVal },
            styles: { ...r.styles, [dragData.colId]: dstStyle, [targetColId]: srcStyle },
          };
        }
        if (r.id === dragData.rowId) {
          return {
            ...r,
            cells: { ...r.cells, [dragData.colId]: dstVal },
            styles: { ...r.styles, [dragData.colId]: dstStyle },
          };
        }
        if (r.id === targetRowId) {
          return {
            ...r,
            cells: { ...r.cells, [targetColId]: srcVal },
            styles: { ...r.styles, [targetColId]: srcStyle },
          };
        }
        return r;
      });
      updateActiveSheet((sheet) => ({ ...sheet, rows: next }));
      setDragData(null);
      onNotify('success', 'تم تبديل ونقل محتوى الخلية');
    } else if (dragData.kind === 'scratch') {
      const sc = scratchCells.find((c) => c.id === dragData.scratchId);
      if (!sc) return;
      const next = rows.map((r) => {
        if (r.id !== targetRowId) return r;
        return {
          ...r,
          cells: { ...r.cells, [targetColId]: sc.text },
          styles: {
            ...r.styles,
            [targetColId]: {
              color: sc.color || undefined,
              bg: sc.bg || undefined,
              bold: sc.bold,
            },
          },
        };
      });
      updateActiveSheet((sheet) => ({ ...sheet, rows: next }));
      setDragData(null);
      onNotify('success', 'تم إفلات الخانة الحرة داخل الجدول');
    }
  };

  // Scratchpad Floating Cells
  const handleAddScratchCell = () => {
    const next: ScratchCell = {
      id: uid('sc'),
      text: 'خانة جديدة — اسحبني للجدول',
      color: '#e2e8f0',
      bg: '#1e2a42',
      bold: false,
    };
    onSaveScratchCells([...scratchCells, next]);
  };

  const updateScratchCell = (id: string, patch: Partial<ScratchCell>) => {
    onSaveScratchCells(
      scratchCells.map((c) => (c.id === id ? { ...c, ...patch } : c))
    );
  };

  const deleteScratchCell = (id: string) => {
    onSaveScratchCells(scratchCells.filter((c) => c.id !== id));
  };

  const csvInputRef = useRef<HTMLInputElement | null>(null);

  const handleImportCSV = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = (await file.text()).replace(/^\uFEFF/, '');
      const lines = text
        .split(/\r?\n/)
        .map((l: string) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) {
        onNotify('error', 'ملف CSV فارغ أو لا يحتوي على صفوف');
        return;
      }
      const parseLine = (line: string) => {
        const res: string[] = [];
        let cur = '';
        let inQ = false;
        for (let i = 0; i < line.length; i++) {
          const ch = line[i];
          if (ch === '"') {
            if (inQ && line[i + 1] === '"') {
              cur += '"';
              i++;
            } else {
              inQ = !inQ;
            }
          } else if (ch === ',' && !inQ) {
            res.push(cur);
            cur = '';
          } else {
            cur += ch;
          }
        }
        res.push(cur);
        return res;
      };

      const dataLines = lines.slice(1);
      const importedRows: InventoryRow[] = dataLines.map((line: string) => {
        const vals = parseLine(line);
        const cells: Record<string, string> = {};
        columns.forEach((col, idx) => {
          cells[col.id] = (vals[idx] || '').trim();
        });
        return {
          id: uid('inv'),
          cells,
          styles: {},
          date: todayISO(),
          createdAt: Date.now(),
        };
      });

      updateActiveSheet((sheet) => ({
        ...sheet,
        rows: [...sheet.rows, ...importedRows],
      }));
      onNotify('success', `تم استيراد ${importedRows.length} صفاً بنجاح`);
    } catch {
      onNotify('error', 'فشل قراءة ملف CSV');
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl sm:text-2xl font-extrabold flex items-center gap-2">
            <FileSpreadsheet className="w-6 h-6 text-emerald-400" />
            <span>جرد المحل المتطور (بديل Excel)</span>
          </h1>
          <p className="text-xs sm:text-sm mt-0.5" style={{ color: 'var(--text-muted)' }}>
            كتابة حرة (أرقام أو نصوص أو معادلات =) · تنقّل بالأسهم وEnter · لصق مباشر من Excel · شيتات متعددة
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={undoStack.length === 0}
            onClick={handleUndo}
            className="flex items-center gap-1 px-3 py-2 rounded-lg border text-xs font-semibold hover:bg-white/5 disabled:opacity-40 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
            title="تراجع (Ctrl+Z)"
          >
            <Undo2 className="w-4 h-4 text-amber-400" />
            <span>تراجع</span>
          </button>
          <button
            type="button"
            onClick={() => csvInputRef.current?.click()}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold hover:bg-white/5 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <Upload className="w-4 h-4 text-emerald-400" />
            <span>استيراد CSV</span>
          </button>
          <input
            ref={csvInputRef}
            type="file"
            accept=".csv,text/csv"
            onChange={handleImportCSV}
            className="hidden"
          />
          <PrintExportMenu
            onNotify={onNotify}
            getPayload={() => ({
              title: `تقرير جرد محل مصطفى ماجك — ${activeSheet?.name || 'الجرد العام'}`,
              filenameBase: `factory_inventory_${activeSheet?.name || 'sheet'}`,
              watermark,
              appName,
              appSubtitle,
              customLogo,
              columns: columns.map((c) => ({ key: c.id, label: c.label })),
              rows: displayedRows.map((r, rIdx) => {
                const obj: Record<string, string | number> = {};
                for (const c of columns) {
                  obj[c.id] = evaluateCellDisplay(r.cells[c.id] ?? '', rIdx, rows, columns);
                }
                return obj;
              }),
              totalsLabel: 'إجمالي عدد القطع بالجرد',
              totalsValue: `${totalPieces} قطعة (${rows.length} صف)`,
              summaryRows: categoryCounters.map((cc) => ({
                label: cc.category,
                value: `${cc.total} قطعة`,
              })),
            })}
          />
          <button
            type="button"
            onClick={() => handleAddRow(columns[0]?.id)}
            className="flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-bold text-slate-950 whitespace-nowrap shrink-0 cursor-pointer hover:brightness-110"
            style={{ backgroundColor: 'var(--primary)' }}
          >
            <Plus className="w-4 h-4" />
            <span>إضافة صف</span>
          </button>
        </div>
      </div>

      {/* Category Item Counters Strip */}
      <div
        className="rounded-xl border p-3.5"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="text-xs sm:text-sm font-bold">عدّاد الأصناف التلقائي ({activeSheet?.name})</h2>
          <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
            الصفوف: {rows.length} · إجمالي الكميات: <strong style={{ color: 'var(--primary)' }}>{totalPieces}</strong>
          </span>
        </div>
        {categoryCounters.length === 0 ? (
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            أضف صفوفاً في الجرد مع تحديد الصنف والكمية ليتم حساب العدد تلقائياً.
          </p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2">
            {categoryCounters.map((item) => (
              <button
                key={item.category}
                type="button"
                onClick={() =>
                  setSearch((prev) => (prev === item.category ? '' : item.category))
                }
                className="text-right rounded-lg border px-3 py-1.5 hover:border-cyan-400/50 transition-colors cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-panel-alt)',
                  borderColor:
                    search === item.category
                      ? 'var(--primary)'
                      : 'var(--border-subtle)',
                }}
              >
                <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                  {item.category}
                </div>
                <div
                  className="text-base font-extrabold tabular-nums"
                  style={{ color: 'var(--primary)' }}
                >
                  {item.total}
                </div>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Sheet Tabs Bar (Multi-Sheet like Excel) */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1">
        {sheets.map((s) => {
          const isCur = s.id === activeSheet?.id;
          return (
            <div
              key={s.id}
              className="flex items-center gap-1 rounded-t-xl border px-3 py-1.5 text-xs font-bold shrink-0"
              style={
                isCur
                  ? {
                      backgroundColor: 'var(--bg-panel)',
                      borderColor: 'var(--primary)',
                      color: 'var(--primary)',
                    }
                  : {
                      backgroundColor: 'var(--bg-panel-alt)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-muted)',
                    }
              }
            >
              {renamingSheetId === s.id ? (
                <input
                  type="text"
                  autoFocus
                  value={sheetRenameVal}
                  onChange={(e) => setSheetRenameVal(e.target.value)}
                  onBlur={() => handleCommitRenameSheet(s.id)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCommitRenameSheet(s.id);
                  }}
                  className="w-24 px-1.5 py-0.5 rounded border text-xs bg-slate-900 text-white"
                />
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    onSaveSheets(sheets, s.id);
                    setSelectedCell(null);
                    setSortState(null);
                  }}
                  onDoubleClick={() => {
                    setRenamingSheetId(s.id);
                    setSheetRenameVal(s.name);
                  }}
                  className="cursor-pointer"
                  title="اضغط للتبديل أو نقرتين لإعادة التسمية"
                >
                  {s.name} ({s.rows.length})
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setRenamingSheetId(s.id);
                  setSheetRenameVal(s.name);
                }}
                className="p-0.5 opacity-60 hover:opacity-100 cursor-pointer"
                title="تسمية الورقة"
              >
                <Pencil className="w-3 h-3" />
              </button>
              {sheets.length > 1 && (
                <button
                  type="button"
                  onClick={() => handleDeleteSheet(s)}
                  className="p-0.5 opacity-60 hover:opacity-100 text-rose-400 cursor-pointer"
                  title="حذف الورقة"
                >
                  <Trash2 className="w-3 h-3" />
                </button>
              )}
            </div>
          );
        })}
        <button
          type="button"
          onClick={handleAddSheet}
          className="flex items-center gap-1 rounded-t-xl border border-dashed px-3 py-1.5 text-xs font-bold hover:bg-white/5 shrink-0 cursor-pointer"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
        >
          <Plus className="w-3.5 h-3.5 text-cyan-400" />
          <span>ورقة جديدة</span>
        </button>
      </div>

      {/* Excel Toolbar + Formula Bar */}
      <div
        className="rounded-xl border p-3.5 space-y-3"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        {/* Row 1: Search, Add Column, Duplicate Row */}
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-4 h-4 absolute right-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="بحث في الورقة الحالية..."
              className="w-full pr-9 pl-3 py-2 rounded-lg border text-sm"
              style={{
                backgroundColor: 'var(--bg-input)',
                borderColor: 'var(--border-subtle)',
              }}
            />
          </div>

          <button
            type="button"
            onClick={handleDuplicateSelectedRow}
            className="flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold hover:bg-white/5 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
            title="تكرار الصف المحدد"
          >
            <CopyPlus className="w-4 h-4 text-sky-400" />
            <span>تكرار صف</span>
          </button>

          {!showAddCol ? (
            <button
              type="button"
              onClick={() => setShowAddCol(true)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-semibold hover:bg-white/5 cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <Columns3 className="w-4 h-4 text-cyan-400" />
              <span>إضافة عمود</span>
            </button>
          ) : (
            <div className="flex items-center gap-1.5">
              <input
                type="text"
                value={newColName}
                onChange={(e) => setNewColName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleAddColumn();
                }}
                placeholder="اسم العمود..."
                autoFocus
                className="px-2.5 py-1.5 rounded-lg border text-xs"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-subtle)',
                }}
              />
              <button
                type="button"
                onClick={handleAddColumn}
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-950 cursor-pointer"
                style={{ backgroundColor: 'var(--primary)' }}
              >
                إضافة
              </button>
              <button
                type="button"
                onClick={() => setShowAddCol(false)}
                className="px-2.5 py-1.5 rounded-lg text-xs border cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                إلغاء
              </button>
            </div>
          )}
        </div>

        {/* Row 2: Cell Formatting Controls */}
        <div
          className="flex flex-wrap items-center gap-2.5 pt-2 border-t text-xs"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <span className="flex items-center gap-1 font-semibold" style={{ color: 'var(--text-muted)' }}>
            <Palette className="w-3.5 h-3.5" />
            <span>تنسيق:</span>
          </span>

          <div className="flex items-center gap-1">
            {TEXT_COLORS.map((tc) => (
              <button
                key={tc.label}
                type="button"
                title={`لون الخط: ${tc.label}`}
                onClick={() => applyCellStyle({ color: tc.value })}
                className={`w-5 h-5 rounded border cursor-pointer ${
                  activeStyle.color === tc.value ? 'ring-2 ring-cyan-400' : ''
                }`}
                style={{
                  backgroundColor: tc.value || '#1e293b',
                  borderColor: 'var(--border-subtle)',
                }}
              />
            ))}
          </div>

          <span style={{ color: 'var(--text-muted)' }}>|</span>

          <div className="flex items-center gap-1">
            {BG_COLORS.map((bc) => (
              <button
                key={bc.label}
                type="button"
                title={`لون الخلية: ${bc.label}`}
                onClick={() => applyCellStyle({ bg: bc.value })}
                className={`w-5 h-5 rounded border cursor-pointer ${
                  activeStyle.bg === bc.value ? 'ring-2 ring-cyan-400' : ''
                }`}
                style={{
                  backgroundColor: bc.value || 'transparent',
                  borderColor: 'var(--border-subtle)',
                }}
              />
            ))}
          </div>

          <span style={{ color: 'var(--text-muted)' }}>|</span>

          <button
            type="button"
            onClick={() => applyCellStyle({ bold: !activeStyle.bold })}
            className={`flex items-center gap-1 px-2 py-1 rounded border cursor-pointer ${
              activeStyle.bold ? 'bg-cyan-500/20 border-cyan-400 text-cyan-300' : ''
            }`}
            style={!activeStyle.bold ? { borderColor: 'var(--border-subtle)' } : undefined}
          >
            <Bold className="w-3.5 h-3.5" />
            <span>عريض</span>
          </button>

          <div className="flex items-center rounded border overflow-hidden" style={{ borderColor: 'var(--border-subtle)' }}>
            <button
              type="button"
              onClick={() => applyCellStyle({ align: 'right' })}
              className={`p-1.5 cursor-pointer ${activeStyle.align === 'right' ? 'bg-cyan-500/20 text-cyan-300' : 'hover:bg-white/5'}`}
              title="محاذاة يمين"
            >
              <AlignRight className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => applyCellStyle({ align: 'center' })}
              className={`p-1.5 cursor-pointer ${activeStyle.align === 'center' ? 'bg-cyan-500/20 text-cyan-300' : 'hover:bg-white/5'}`}
              title="توسيط"
            >
              <AlignCenter className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => applyCellStyle({ align: 'left' })}
              className={`p-1.5 cursor-pointer ${activeStyle.align === 'left' ? 'bg-cyan-500/20 text-cyan-300' : 'hover:bg-white/5'}`}
              title="محاذاة يسار"
            >
              <AlignLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          <button
            type="button"
            onClick={() => applyCellStyle({ bg: activeStyle.bg, color: activeStyle.color, bold: activeStyle.bold }, true)}
            className="px-2 py-1 rounded border hover:bg-white/5 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
            title="تطبيق تنسيق الخلية على الصف بالكامل"
          >
            تلوين الصف كله
          </button>

          <button
            type="button"
            onClick={clearSelectedFormat}
            className="p-1.5 rounded border hover:bg-white/5 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
            title="مسح تنسيق الخلية"
          >
            <Eraser className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Row 3: Excel Formula Bar (fx) */}
        <div
          className="flex items-center gap-2 pt-2 border-t text-xs"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <span
            className="px-2.5 py-1 rounded-md font-mono-num font-bold min-w-[54px] text-center"
            style={{ backgroundColor: 'var(--bg-input)', color: 'var(--primary)' }}
          >
            {selectedCoord ? selectedCoord.ref : 'fx'}
          </span>
          <span className="font-serif italic font-bold text-cyan-400">fx</span>
          <input
            type="text"
            disabled={!selectedCell}
            value={selectedCoord ? selectedCoord.raw : ''}
            onChange={(e) => {
              if (selectedCell) {
                updateCellValue(selectedCell.rowId, selectedCell.colId, e.target.value);
              }
            }}
            placeholder={
              selectedCell
                ? 'اكتب أي نص أو رقم أو معادلة مثل =12*350 أو =SUM(C) ...'
                : 'اضغط على أي خلية للتحرير أو كتابة معادلة (=)...'
            }
            className="flex-1 px-3 py-1.5 rounded-lg border text-xs sm:text-sm focus:outline-none focus:border-cyan-400"
            style={{ backgroundColor: 'var(--bg-input)', borderColor: 'var(--border-subtle)' }}
          />
          {selectedCoord && selectedCoord.raw.startsWith('=') && (
            <span className="text-xs font-bold text-emerald-400 tabular-nums shrink-0">
              الناتج: {selectedCoord.evaluated}
            </span>
          )}
        </div>
      </div>

      {/* Excel-like Editable Grid */}
      <div
        data-excel-grid
        className="rounded-xl border overflow-hidden"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="overflow-x-auto">
          <table className="w-full text-xs sm:text-sm border-collapse">
            <thead>
              {/* Excel Column Letters Row (A, B, C...) */}
              <tr
                className="border-b text-center text-[11px] font-mono-num"
                style={{
                  backgroundColor: 'var(--bg-input)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                <th className="py-1 px-2 border-l" style={{ borderColor: 'var(--border-subtle)' }}></th>
                {columns.map((col, idx) => (
                  <th
                    key={col.id}
                    className="py-1 px-2 border-r"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {colIndexToLetter(idx)}
                  </th>
                ))}
                <th className="py-1 px-2"></th>
              </tr>

              {/* Column Labels & Actions */}
              <tr
                className="border-b text-right"
                style={{
                  backgroundColor: 'var(--bg-panel-alt)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <th className="py-2.5 px-2 w-12 text-center" style={{ color: 'var(--text-muted)' }}>
                  #
                </th>
                {columns.map((col, cIdx) => (
                  <th
                    key={col.id}
                    className="py-2 px-2.5 font-bold border-r min-w-[140px]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {renamingColId === col.id ? (
                      <input
                        type="text"
                        value={renameValue}
                        onChange={(e) => setRenameValue(e.target.value)}
                        onBlur={() => handleCommitRenameColumn(col.id)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') handleCommitRenameColumn(col.id);
                        }}
                        autoFocus
                        className="w-full px-2 py-0.5 rounded border text-xs"
                        style={{
                          backgroundColor: 'var(--bg-input)',
                          borderColor: 'var(--primary)',
                        }}
                      />
                    ) : (
                      <div className="flex items-center justify-between gap-1.5">
                        <span className="truncate">{col.label}</span>
                        <div className="flex items-center gap-0.5 opacity-75 hover:opacity-100 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setSortState((prev) =>
                                prev?.colId === col.id
                                  ? prev.dir === 'asc'
                                    ? { colId: col.id, dir: 'desc' }
                                    : null
                                  : { colId: col.id, dir: 'asc' }
                              )
                            }
                            title="فرز تصاعدي / تنازلي"
                            className={`p-0.5 cursor-pointer ${
                              sortState?.colId === col.id ? 'text-cyan-400' : 'hover:text-cyan-400'
                            }`}
                          >
                            <ArrowDownUp className="w-3 h-3" />
                          </button>
                          {cIdx > 0 && (
                            <button
                              type="button"
                              onClick={() => handleMoveColumn(col.id, 'right')}
                              title="تحريك لليمين"
                              className="p-0.5 hover:text-cyan-400 cursor-pointer"
                            >
                              <ChevronRight className="w-3 h-3" />
                            </button>
                          )}
                          {cIdx < columns.length - 1 && (
                            <button
                              type="button"
                              onClick={() => handleMoveColumn(col.id, 'left')}
                              title="تحريك لليسار"
                              className="p-0.5 hover:text-cyan-400 cursor-pointer"
                            >
                              <ChevronLeft className="w-3 h-3" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => {
                              setRenamingColId(col.id);
                              setRenameValue(col.label);
                            }}
                            title="إعادة تسمية العمود"
                            className="p-0.5 hover:text-cyan-400 cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                          {columns.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleDeleteColumn(col)}
                              title="حذف العمود"
                              className="p-0.5 hover:text-rose-400 cursor-pointer"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </th>
                ))}
                <th className="py-2.5 px-2 w-12 text-center" style={{ color: 'var(--text-muted)' }}>
                  حذف
                </th>
              </tr>
            </thead>
            <tbody>
              {displayedRows.length === 0 ? (
                <tr>
                  <td
                    colSpan={columns.length + 2}
                    className="py-10 text-center text-sm"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    جدول الجرد فارغ. اضغط "إضافة صف" أو الصق جدولاً من Excel مباشرة.
                  </td>
                </tr>
              ) : (
                displayedRows.map((row, idx) => (
                  <tr
                    key={row.id}
                    draggable
                    onDragStart={() => setDragData({ kind: 'row', rowId: row.id })}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => handleDropOnRow(e, row.id)}
                    className="border-b last:border-b-0 hover:bg-white/[0.03]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <td
                      className="py-2 px-2 text-center cursor-grab active:cursor-grabbing select-none"
                      title="اسحب لإعادة ترتيب الصف"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <div className="flex items-center justify-center gap-0.5 font-mono-num text-xs">
                        <GripVertical className="w-3.5 h-3.5 opacity-60" />
                        <span>{idx + 1}</span>
                      </div>
                    </td>

                    {columns.map((col, cIdx) => {
                      const rawVal = row.cells[col.id] ?? '';
                      const isEditingThis =
                        editingFormulaCell?.rowId === row.id &&
                        editingFormulaCell?.colId === col.id;
                      const displayVal =
                        rawVal.startsWith('=') && !isEditingThis
                          ? evaluateCellDisplay(rawVal, idx, rows, columns)
                          : rawVal;

                      const st = row.styles[col.id] || {};
                      const isSelected =
                        selectedCell?.rowId === row.id &&
                        selectedCell?.colId === col.id;
                      const alignClass =
                        st.align === 'center'
                          ? 'text-center'
                          : st.align === 'left'
                          ? 'text-left'
                          : 'text-right';

                      return (
                        <td
                          key={col.id}
                          draggable
                          onDragStart={(e) => {
                            e.stopPropagation();
                            setDragData({
                              kind: 'cell',
                              rowId: row.id,
                              colId: col.id,
                            });
                          }}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={(e) => {
                            e.stopPropagation();
                            handleDropOnCell(e, row.id, col.id);
                          }}
                          onClick={() =>
                            setSelectedCell({ rowId: row.id, colId: col.id })
                          }
                          className={`p-0 border-r transition-colors ${
                            isSelected ? 'ring-2 ring-inset ring-cyan-400' : ''
                          }`}
                          style={{
                            borderColor: 'var(--border-subtle)',
                            backgroundColor: st.bg || 'transparent',
                          }}
                        >
                          <input
                            ref={(el) => {
                              cellInputRefs.current[`${row.id}:${col.id}`] = el;
                            }}
                            type="text"
                            dir="auto"
                            value={displayVal}
                            onFocus={() => {
                              setSelectedCell({ rowId: row.id, colId: col.id });
                              setEditingFormulaCell({ rowId: row.id, colId: col.id });
                            }}
                            onBlur={() => setEditingFormulaCell(null)}
                            onKeyDown={(e) => handleCellKeyDown(e, idx, cIdx)}
                            onPaste={(e) => handleCellPaste(e, idx, cIdx)}
                            onChange={(e) =>
                              updateCellValue(row.id, col.id, e.target.value, false)
                            }
                            className={`w-full px-3 py-2 bg-transparent focus:outline-none text-xs sm:text-sm ${alignClass} ${
                              st.bold ? 'font-bold' : ''
                            }`}
                            style={{ color: st.color || 'var(--text-main)' }}
                          />
                        </td>
                      );
                    })}

                    <td className="py-2 px-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleDeleteRow(row.id)}
                        className="p-1.5 rounded-lg hover:bg-white/10 text-rose-400 cursor-pointer"
                        title="حذف الصف"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>

            {/* Excel Auto-Totals Footer Row */}
            {rows.length > 0 && (
              <tfoot>
                <tr
                  className="border-t font-bold text-xs"
                  style={{
                    backgroundColor: 'var(--bg-panel-alt)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <td className="py-2 px-2 text-center" style={{ color: 'var(--primary)' }}>
                    Σ
                  </td>
                  {columns.map((col) => {
                    const t = columnTotals[col.id];
                    return (
                      <td
                        key={col.id}
                        className="py-2 px-3 border-r tabular-nums"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        {t?.hasNums ? (
                          <span style={{ color: 'var(--primary)' }}>
                            المجموع: {t.sum}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>
                            مملوء: {t?.count || 0}
                          </span>
                        )}
                      </td>
                    );
                  })}
                  <td></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* Custom Draggable & Formattable Scratch Cells */}
      <div
        className="rounded-xl border p-4 space-y-3"
        style={{ backgroundColor: 'var(--bg-panel)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-bold">خانات حرة (إضافة وتنسيق وسحب للجدول)</h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              اكتب أي ملاحظة أو صنف في خانة حرة وقم بتنسيقها ثم اسحبها وأفلتها داخل أي خلية في الجدول
            </p>
          </div>
          <button
            type="button"
            onClick={handleAddScratchCell}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold hover:bg-white/5 cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <Plus className="w-3.5 h-3.5 text-cyan-400" />
            <span>إضافة خانة حرة</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {scratchCells.map((sc) => (
            <div
              key={sc.id}
              draggable
              onDragStart={() =>
                setDragData({ kind: 'scratch', scratchId: sc.id })
              }
              className="rounded-lg border p-2.5 flex flex-col gap-2 cursor-grab active:cursor-grabbing"
              style={{
                backgroundColor: sc.bg || 'var(--bg-panel-alt)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center gap-2">
                <GripVertical className="w-4 h-4 shrink-0 opacity-60" />
                <input
                  type="text"
                  value={sc.text}
                  onChange={(e) =>
                    updateScratchCell(sc.id, { text: e.target.value })
                  }
                  className={`flex-1 bg-transparent text-xs sm:text-sm focus:outline-none ${
                    sc.bold ? 'font-bold' : ''
                  }`}
                  style={{ color: sc.color || 'var(--text-main)' }}
                />
                <button
                  type="button"
                  onClick={() => deleteScratchCell(sc.id)}
                  className="p-1 text-rose-400 hover:bg-white/10 rounded cursor-pointer"
                  title="حذف الخانة"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/10">
                <div className="flex items-center gap-1">
                  {TEXT_COLORS.slice(1, 6).map((tc) => (
                    <button
                      key={tc.value}
                      type="button"
                      onClick={() => updateScratchCell(sc.id, { color: tc.value })}
                      className="w-4 h-4 rounded-full border border-white/20 cursor-pointer"
                      style={{ backgroundColor: tc.value }}
                      title={`لون النص: ${tc.label}`}
                    />
                  ))}
                </div>
                <button
                  type="button"
                  onClick={() => updateScratchCell(sc.id, { bold: !sc.bold })}
                  className={`px-2 py-0.5 rounded text-[11px] border cursor-pointer ${
                    sc.bold ? 'border-cyan-400 text-cyan-300' : 'border-white/15'
                  }`}
                >
                  عريض
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
