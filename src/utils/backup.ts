import type { ElgeniusDB } from '../types/elgenius';
import { createDefaultDB, DEFAULT_INVENTORY_COLUMNS } from './storage';

export function getBackupFilename(appName = 'factory'): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const mm = String(now.getMinutes()).padStart(2, '0');
  const slug = appName
    .trim()
    .toLowerCase()
    .replace(/[^\w\u0600-\u06FF]+/g, '_')
    .replace(/^_+|_+$/g, '') || 'factory';
  return `${slug}_backup_${y}-${m}-${d}_${hh}-${mm}.json`;
}

export function buildBackupPayloadString(db: ElgeniusDB): string {
  return JSON.stringify(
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
}

export async function downloadBackupJSON(db: ElgeniusDB): Promise<{
  filename: string;
  usedPicker: boolean;
}> {
  const filename = getBackupFilename(db.settings.appName);
  const payload = buildBackupPayloadString(db);

  const picker = (
    window as unknown as {
      showSaveFilePicker?: (opts: unknown) => Promise<{
        createWritable: () => Promise<{
          write: (data: string) => Promise<void>;
          close: () => Promise<void>;
        }>;
      }>;
    }
  ).showSaveFilePicker;

  if (typeof picker === 'function') {
    try {
      const handle = await picker({
        suggestedName: filename,
        types: [
          {
            description: 'ملف نسخة احتياطية لقاعدة البيانات JSON',
            accept: { 'application/json': ['.json'] },
          },
        ],
      });
      const writable = await handle.createWritable();
      await writable.write(payload);
      await writable.close();
      return { filename, usedPicker: true };
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw err;
      }
    }
  }

  const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return { filename, usedPicker: false };
}

/**
 * Allows user to pick a local folder (e.g. a synced Google Drive for Desktop folder or USB/D: drive)
 * and write the daily backup file directly inside it.
 */
export async function saveBackupToPickedFolder(db: ElgeniusDB): Promise<string> {
  const dirPicker = (
    window as unknown as {
      showDirectoryPicker?: (opts?: unknown) => Promise<{
        name: string;
        getFileHandle: (
          name: string,
          opts?: { create?: boolean }
        ) => Promise<{
          createWritable: () => Promise<{
            write: (data: string) => Promise<void>;
            close: () => Promise<void>;
          }>;
        }>;
      }>;
    }
  ).showDirectoryPicker;

  if (typeof dirPicker !== 'function') {
    throw new Error('اختيار المجلد المباشر غير مدعوم في هذا المتصفح — استخدم زر تنزيل النسخة الاحتياطية.');
  }

  const dirHandle = await dirPicker({ mode: 'readwrite' });
  const filename = getBackupFilename(db.settings.appName);
  const fileHandle = await dirHandle.getFileHandle(filename, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(buildBackupPayloadString(db));
  await writable.close();
  return `${dirHandle.name}/${filename}`;
}

const VALID_THEMES = [
  'default',
  'crimson',
  'emerald',
  'violet',
  'amber',
  'arctic',
  'rose',
  'cobalt',
  'lime',
  'obsidian',
] as const;

const VALID_MOUSE = [
  'smoke',
  'fire',
  'water',
  'lightning',
  'stars',
  'snow',
  'bubbles',
  'matrix',
  'laser',
  'confetti',
  'none',
] as const;

const VALID_DASHBOARDS = [
  'classic',
  'executive',
  'production',
  'finance',
  'compact',
] as const;

const VALID_SORT_MODES = ['manual', 'priority', 'schedule', 'status'] as const;

export function parseAndValidateBackupJSON(jsonText: string): ElgeniusDB {
  let raw: unknown;
  try {
    raw = JSON.parse(jsonText);
  } catch {
    throw new Error('الملف المحدد ليس بصيغة JSON صالحة.');
  }

  if (!raw || typeof raw !== 'object') {
    throw new Error('بنية ملف النسخة الاحتياطية غير صالحة.');
  }

  const obj = raw as Record<string, unknown>;
  const requiredArrays = [
    'tickets',
    'tasks',
    'reminders',
    'warehouses',
    'warehouseTxs',
    'customers',
    'parts',
    'income',
    'expenses',
    'advances',
    'inventory',
  ];

  const hasAtLeastOneArray = requiredArrays.some((k) => Array.isArray(obj[k]));
  if (!hasAtLeastOneArray) {
    throw new Error('ملف النسخة الاحتياطية لا يحتوي على جداول المحل المعتمدة.');
  }

  const defaults = createDefaultDB().settings;
  const rawSettings =
    obj.settings && typeof obj.settings === 'object'
      ? (obj.settings as Record<string, unknown>)
      : {};

  const theme = VALID_THEMES.includes(rawSettings.theme as (typeof VALID_THEMES)[number])
    ? (rawSettings.theme as ElgeniusDB['settings']['theme'])
    : 'default';

  const mouseEffect = VALID_MOUSE.includes(
    rawSettings.mouseEffect as (typeof VALID_MOUSE)[number]
  )
    ? (rawSettings.mouseEffect as ElgeniusDB['settings']['mouseEffect'])
    : 'smoke';

  const dashboardStyle = VALID_DASHBOARDS.includes(
    rawSettings.dashboardStyle as (typeof VALID_DASHBOARDS)[number]
  )
    ? (rawSettings.dashboardStyle as ElgeniusDB['settings']['dashboardStyle'])
    : 'classic';

  const taskSortMode = VALID_SORT_MODES.includes(
    rawSettings.taskSortMode as (typeof VALID_SORT_MODES)[number]
  )
    ? (rawSettings.taskSortMode as ElgeniusDB['settings']['taskSortMode'])
    : 'manual';

  const invRows = Array.isArray(obj.inventory) ? obj.inventory : [];
  const invCols =
    Array.isArray(rawSettings.inventoryColumns) &&
    rawSettings.inventoryColumns.length > 0
      ? rawSettings.inventoryColumns
      : DEFAULT_INVENTORY_COLUMNS;
  const invSheets =
    Array.isArray(rawSettings.inventorySheets) &&
    rawSettings.inventorySheets.length > 0
      ? (rawSettings.inventorySheets as ElgeniusDB['settings']['inventorySheets'])
      : [
          {
            id: 'sheet_main',
            name: 'جرد محل مصطفى ماجك',
            columns: invCols,
            rows: invRows,
          },
        ];

  return {
    tickets: Array.isArray(obj.tickets) ? obj.tickets : [],
    tasks: Array.isArray(obj.tasks) ? obj.tasks : [],
    reminders: Array.isArray(obj.reminders) ? obj.reminders : [],
    whatsappMessages: Array.isArray(obj.whatsappMessages) ? obj.whatsappMessages : [],
    warehouses: Array.isArray(obj.warehouses) ? obj.warehouses : [],
    warehouseTxs: Array.isArray(obj.warehouseTxs) ? obj.warehouseTxs : [],
    customers: Array.isArray(obj.customers) ? obj.customers : [],
    parts: Array.isArray(obj.parts) ? obj.parts : [],
    income: Array.isArray(obj.income) ? obj.income : [],
    expenses: Array.isArray(obj.expenses) ? obj.expenses : [],
    advances: Array.isArray(obj.advances) ? obj.advances : [],
    inventory: invRows,
    settings: {
      appName:
        typeof rawSettings.appName === 'string' && rawSettings.appName.trim()
          ? rawSettings.appName
          : defaults.appName,
      appSubtitle:
        typeof rawSettings.appSubtitle === 'string'
          ? rawSettings.appSubtitle
          : defaults.appSubtitle,
      customLogo:
        typeof rawSettings.customLogo === 'string' ? rawSettings.customLogo : '',
      theme,
      mouseEffect,
      dashboardStyle,
      taskSortMode,
      animationsEnabled:
        typeof rawSettings.animationsEnabled === 'boolean'
          ? rawSettings.animationsEnabled
          : true,
      printWatermark:
        typeof rawSettings.printWatermark === 'boolean'
          ? rawSettings.printWatermark
          : true,
      autoDailyBackup:
        typeof rawSettings.autoDailyBackup === 'boolean'
          ? rawSettings.autoDailyBackup
          : true,
      lastAutoBackupDate:
        typeof rawSettings.lastAutoBackupDate === 'string'
          ? rawSettings.lastAutoBackupDate
          : '',
      pinCode: typeof rawSettings.pinCode === 'string' ? rawSettings.pinCode : '',
      shopPhone:
        typeof rawSettings.shopPhone === 'string'
          ? rawSettings.shopPhone
          : defaults.shopPhone,
      shopAddress:
        typeof rawSettings.shopAddress === 'string'
          ? rawSettings.shopAddress
          : defaults.shopAddress,
      inventoryColumns: invCols,
      inventorySheets: invSheets,
      activeInventorySheetId:
        typeof rawSettings.activeInventorySheetId === 'string' &&
        invSheets.some((s) => s.id === rawSettings.activeInventorySheetId)
          ? rawSettings.activeInventorySheetId
          : invSheets[0].id,
      scratchCells: Array.isArray(rawSettings.scratchCells)
        ? rawSettings.scratchCells
        : [],
    },
  };
}
