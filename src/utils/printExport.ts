import { esc, formatArabicDateFull, getActiveLogo } from './storage';

export interface ExportColumn {
  key: string;
  label: string;
}

export interface ExportPayload {
  title: string;
  filenameBase: string;
  columns: ExportColumn[];
  rows: Record<string, string | number>[];
  totalsLabel: string;
  totalsValue: string;
  summaryRows?: { label: string; value: string }[];
  watermark: boolean;
  appName?: string;
  appSubtitle?: string;
  customLogo?: string;
}

function triggerFileDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/**
 * Exports UTF-8 with BOM CSV file for Arabic Excel compatibility
 */
export function exportToExcelCSV(payload: ExportPayload): void {
  const headers = payload.columns.map((c) => `"${String(c.label).replace(/"/g, '""')}"`);
  const lines: string[] = [headers.join(',')];

  for (const row of payload.rows) {
    const vals = payload.columns.map((c) => {
      const cell = row[c.key] ?? '';
      return `"${String(cell).replace(/"/g, '""')}"`;
    });
    lines.push(vals.join(','));
  }

  lines.push('');
  lines.push(`"${payload.totalsLabel}","${payload.totalsValue}"`);
  if (payload.summaryRows && payload.summaryRows.length > 0) {
    for (const s of payload.summaryRows) {
      lines.push(`"${s.label}","${s.value}"`);
    }
  }

  const csvContent = '\uFEFF' + lines.join('\r\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  triggerFileDownload(blob, `${payload.filenameBase}.csv`);
}

/**
 * Exports RTL Word (.doc) document with styled table & totals
 */
export function exportToWordDoc(payload: ExportPayload): void {
  const dateStr = formatArabicDateFull();
  const brandTitle = payload.appName || 'مصطفى ماجك';
  const brandSub = payload.appSubtitle || 'محل الألعاب السحرية والخدع والمقالب';

  const headerCells = payload.columns
    .map(
      (c) =>
        `<th style="background:#0f172a;color:#ffffff;padding:8px 10px;border:1px solid #cbd5e1;text-align:right;font-size:13px;">${esc(c.label)}</th>`
    )
    .join('');

  const bodyRows = payload.rows
    .map((r, idx) => {
      const bg = idx % 2 === 0 ? '#ffffff' : '#f8fafc';
      const cells = payload.columns
        .map(
          (c) =>
            `<td style="padding:7px 10px;border:1px solid #cbd5e1;font-size:12px;color:#0f172a;">${esc(
              r[c.key] ?? ''
            )}</td>`
        )
        .join('');
      return `<tr style="background:${bg};">${cells}</tr>`;
    })
    .join('');

  const extraSummaryHtml =
    payload.summaryRows && payload.summaryRows.length > 0
      ? `<div style="margin-top:12px;padding:10px;background:#f1f5f9;border:1px solid #cbd5e1;">
          <strong>تفاصيل إضافية:</strong><br/>
          ${payload.summaryRows
            .map(
              (s) =>
                `<span style="display:inline-block;margin-left:16px;font-size:12px;">• ${esc(
                  s.label
                )}: <b>${esc(s.value)}</b></span>`
            )
            .join('')}
        </div>`
      : '';

  const html = `
<html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:w="urn:schemas-microsoft-com:office:word" xmlns="http://www.w3.org/TR/REC-html40" dir="rtl" lang="ar">
<head>
  <meta charset="utf-8" />
  <title>${esc(payload.title)} - ${esc(brandTitle)}</title>
</head>
<body style="font-family:'Segoe UI',Tahoma,Arial,sans-serif;direction:rtl;color:#0f172a;">
  <div style="border-bottom:3px solid #06b6d4;padding-bottom:10px;margin-bottom:16px;">
    <h1 style="margin:0;color:#0f172a;font-size:22px;">${esc(brandTitle)} — ${esc(brandSub)}</h1>
    <p style="margin:4px 0 0;color:#475569;font-size:13px;">التقرير: <strong>${esc(
      payload.title
    )}</strong> | التاريخ: ${esc(dateStr)} | عدد السجلات: ${payload.rows.length}</p>
  </div>
  <table style="width:100%;border-collapse:collapse;direction:rtl;">
    <thead><tr>${headerCells}</tr></thead>
    <tbody>${bodyRows}</tbody>
    <tfoot>
      <tr style="background:#e0f2fe;font-weight:bold;">
        <td colspan="${Math.max(1, payload.columns.length - 1)}" style="padding:9px 10px;border:1px solid #94a3b8;text-align:right;">${esc(
          payload.totalsLabel
        )}</td>
        <td style="padding:9px 10px;border:1px solid #94a3b8;text-align:right;color:#0369a1;">${esc(
          payload.totalsValue
        )}</td>
      </tr>
    </tfoot>
  </table>
  ${extraSummaryHtml}
  <p style="margin-top:20px;font-size:11px;color:#64748b;text-align:center;border-top:1px solid #e2e8f0;padding-top:8px;">
    تم إنشاء هذا التقرير عبر نظام ${esc(brandTitle)} — ${esc(dateStr)}
  </p>
</body>
</html>`;

  const blob = new Blob(['\uFEFF', html], {
    type: 'application/msword;charset=utf-8',
  });
  triggerFileDownload(blob, `${payload.filenameBase}.doc`);
}

/**
 * Prints professional A4 report using an isolated hidden iframe
 */
export function printA4Report(payload: ExportPayload): void {
  const dateStr = formatArabicDateFull();
  const brandTitle = payload.appName || 'مصطفى ماجك';
  const brandSub = payload.appSubtitle || 'محل الألعاب السحرية والخدع والمقالب';
  const logoRaw = getActiveLogo(payload.customLogo);
  const absoluteLogoUrl = logoRaw.startsWith('data:')
    ? logoRaw
    : new URL(logoRaw, window.location.origin).href;

  const headerCells = payload.columns
    .map((c) => `<th>${esc(c.label)}</th>`)
    .join('');

  const bodyRows =
    payload.rows.length > 0
      ? payload.rows
          .map((r) => {
            const cells = payload.columns
              .map((c) => `<td>${esc(r[c.key] ?? '')}</td>`)
              .join('');
            return `<tr>${cells}</tr>`;
          })
          .join('')
      : `<tr><td colspan="${payload.columns.length}" style="text-align:center;padding:18px;color:#64748b;">لا توجد سجلات لعرضها</td></tr>`;

  const extraSummaryHtml =
    payload.summaryRows && payload.summaryRows.length > 0
      ? `<div class="summary-grid">
          ${payload.summaryRows
            .map(
              (s) =>
                `<div class="summary-chip"><span>${esc(s.label)}:</span> <strong>${esc(
                  s.value
                )}</strong></div>`
            )
            .join('')}
        </div>`
      : '';

  const watermarkHtml = payload.watermark
    ? `<div class="watermark">
        <img src="${esc(absoluteLogoUrl)}" alt="Watermark" />
        <div class="watermark-text">${esc(brandTitle)}</div>
      </div>`
    : '';

  const docHtml = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>${esc(payload.title)} - ${esc(brandTitle)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 16px;
      font-family: "Segoe UI", Tahoma, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      direction: rtl;
      position: relative;
    }
    .watermark {
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%) rotate(-24deg);
      opacity: 0.065;
      pointer-events: none;
      text-align: center;
      z-index: 0;
    }
    .watermark img {
      width: 240px;
      height: 240px;
      object-fit: contain;
      border-radius: 50%;
    }
    .watermark-text {
      font-size: 48px;
      font-weight: 800;
      letter-spacing: 2px;
      color: #0f172a;
      margin-top: 8px;
    }
    .sheet { position: relative; z-index: 1; }
    .report-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      border-bottom: 3px solid #06b6d4;
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .brand-block {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand-logo {
      width: 60px;
      height: 60px;
      border-radius: 50%;
      object-fit: cover;
      border: 2px solid #06b6d4;
    }
    .brand-name {
      margin: 0;
      font-size: 22px;
      font-weight: 800;
      color: #0f172a;
    }
    .brand-sub {
      margin: 2px 0 0;
      font-size: 12px;
      color: #475569;
    }
    .meta-block {
      text-align: left;
      font-size: 12px;
      color: #334155;
      line-height: 1.6;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      margin-top: 8px;
      font-size: 12px;
    }
    th {
      background: #0f172a;
      color: #ffffff;
      padding: 8px 9px;
      text-align: right;
      border: 1px solid #334155;
      font-weight: 700;
    }
    td {
      padding: 7px 9px;
      border: 1px solid #cbd5e1;
      text-align: right;
      vertical-align: middle;
    }
    tbody tr:nth-child(even) { background: #f8fafc; }
    tfoot td {
      background: #ecfeff;
      font-weight: 800;
      border-top: 2px solid #06b6d4;
      color: #0e7490;
      padding: 9px;
    }
    .summary-grid {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
      margin-top: 12px;
      padding: 10px;
      background: #f8fafc;
      border: 1px solid #cbd5e1;
      border-radius: 6px;
    }
    .summary-chip {
      font-size: 12px;
      padding: 4px 10px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 4px;
    }
    .report-footer {
      margin-top: 22px;
      padding-top: 10px;
      border-top: 1px solid #cbd5e1;
      display: flex;
      justify-content: space-between;
      font-size: 11px;
      color: #64748b;
    }
  </style>
</head>
<body>
  ${watermarkHtml}
  <div class="sheet">
    <div class="report-header">
      <div class="brand-block">
        <img class="brand-logo" src="${esc(absoluteLogoUrl)}" alt="Brand Logo" />
        <div>
          <h1 class="brand-name">${esc(brandTitle)}</h1>
          <p class="brand-sub">${esc(brandSub)}</p>
        </div>
      </div>
      <div class="meta-block">
        <div><strong>${esc(payload.title)}</strong></div>
        <div>التاريخ: ${esc(dateStr)}</div>
        <div>عدد السجلات: <strong>${payload.rows.length}</strong></div>
      </div>
    </div>

    <table>
      <thead><tr>${headerCells}</tr></thead>
      <tbody>${bodyRows}</tbody>
      <tfoot>
        <tr>
          <td colspan="${Math.max(1, payload.columns.length - 1)}">${esc(
            payload.totalsLabel
          )}</td>
          <td>${esc(payload.totalsValue)}</td>
        </tr>
      </tfoot>
    </table>

    ${extraSummaryHtml}

    <div class="report-footer">
      <span>${esc(brandTitle)} — تقرير رسمي مطبوع</span>
      <span>تاريخ الطباعة: ${esc(dateStr)}</span>
    </div>
  </div>
</body>
</html>`;

  const existing = document.getElementById('elgenius-print-frame');
  if (existing) existing.remove();

  const iframe = document.createElement('iframe');
  iframe.id = 'elgenius-print-frame';
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.srcdoc = docHtml;

  iframe.onload = () => {
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        window.print();
      }
    }, 250);
  };

  document.body.appendChild(iframe);
}

export interface TicketReceiptItem {
  productName: string;
  colorName?: string;
  quantity: number;
  unitPrice: number;
  lineTotal: number;
}

export interface TicketReceiptData {
  ticketNumber: string;
  customerName: string;
  customerPhone?: string;
  shippingAddress?: string;
  clientCategory?: string;
  deviceType: string;
  model: string;
  fabricType?: string;
  accessories?: string;
  items?: TicketReceiptItem[];
  itemsSubtotal?: number;
  shippingFee?: number;
  unitType?: string;
  unitsCount?: number;
  totalPieces?: number;
  issue: string;
  cost: number;
  deposit?: number;
  paymentMethod?: string;
  status: string;
  technician?: string;
  deliveryDate?: string;
  date: string;
  shopPhone?: string;
  shopAddress?: string;
  watermark: boolean;
  appName?: string;
  customLogo?: string;
}

export function printTicketReceipt(t: TicketReceiptData): void {
  const brandTitle = t.appName || 'مصطفى ماجك';
  const logoRaw = getActiveLogo(t.customLogo);
  const absoluteLogoUrl = logoRaw.startsWith('data:')
    ? logoRaw
    : new URL(logoRaw, window.location.origin).href;
  const dateStr = formatArabicDateFull();
  const total = Math.max(0, Number(t.cost) || 0);
  const shipping = Math.max(0, Number(t.shippingFee) || 0);
  const paid = Math.max(0, Number(t.deposit) || 0);
  const remaining = Math.max(0, total - paid);
  const subtotal = t.itemsSubtotal ?? Math.max(0, total - shipping);

  const wm = t.watermark
    ? `<div class="wm"><img src="${esc(absoluteLogoUrl)}" alt="" /><div>${esc(brandTitle)}</div></div>`
    : '';

  const itemsRowsHtml =
    t.items && t.items.length > 0
      ? t.items
          .map(
            (i) => `<tr>
              <td>${esc(i.productName)}${i.colorName ? ` (${esc(i.colorName)})` : ''}</td>
              <td style="text-align:center;">${i.quantity}</td>
              <td style="text-align:center;">${Number(i.unitPrice).toLocaleString('en-US')} ج.م</td>
              <td style="text-align:center;font-weight:700;">${Number(i.lineTotal).toLocaleString('en-US')} ج.م</td>
            </tr>`
          )
          .join('')
      : `<tr><td colspan="4">${esc(t.model || t.issue)}</td></tr>`;

  const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
  <meta charset="utf-8" />
  <title>فاتورة ${esc(t.ticketNumber)} - ${esc(brandTitle)}</title>
  <style>
    @page { size: A5; margin: 10mm; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      padding: 14px;
      font-family: "Segoe UI", Tahoma, Arial, sans-serif;
      color: #0f172a;
      direction: rtl;
      background: #ffffff;
    }
    .wm {
      position: fixed;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%) rotate(-24deg);
      opacity: 0.06;
      text-align: center;
      pointer-events: none;
    }
    .wm img { width: 170px; height: 170px; border-radius: 50%; object-fit: cover; }
    .wm div { font-size: 34px; font-weight: 800; }
    .card { position: relative; z-index: 1; border: 2px solid #0f172a; border-radius: 10px; padding: 14px; }
    .top { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #d97706; padding-bottom: 10px; margin-bottom: 12px; }
    .brand { display: flex; align-items: center; gap: 10px; }
    .brand img { width: 52px; height: 52px; border-radius: 50%; border: 2px solid #d97706; object-fit: cover; }
    .tkt-badge { background: #0f172a; color: #fde68a; padding: 6px 12px; border-radius: 6px; font-weight: 800; font-size: 14px; }
    table { width: 100%; border-collapse: collapse; font-size: 11.5px; margin-bottom: 10px; }
    th { background: #0f172a; color: #fff; padding: 5px 7px; border: 1px solid #cbd5e1; text-align: right; }
    td { padding: 5px 7px; border: 1px solid #cbd5e1; }
    td.lbl { background: #f8fafc; font-weight: 700; width: 28%; }
    .money-grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; margin-bottom: 10px; }
    .money-box { background: #f8fafc; border: 1px solid #cbd5e1; padding: 6px; border-radius: 6px; text-align: center; }
    .money-box.hi { background: #fef3c7; border-color: #d97706; }
    .money-lbl { font-size: 10px; color: #475569; }
    .money-val { font-size: 12.5px; font-weight: 800; margin-top: 2px; }
    .terms { font-size: 10.5px; color: #475569; line-height: 1.5; border-top: 1px dashed #cbd5e1; padding-top: 7px; }
    .signs { display: flex; justify-content: space-between; margin-top: 14px; font-size: 11px; font-weight: 700; }
  </style>
</head>
<body>
  ${wm}
  <div class="card">
    <div class="top">
      <div class="brand">
        <img src="${esc(absoluteLogoUrl)}" alt="Brand" />
        <div>
          <div style="font-size:19px;font-weight:800;">${esc(brandTitle)}</div>
          <div style="font-size:10.5px;color:#475569;">${esc(t.shopAddress || 'محل الألعاب السحرية والخدع والمقالب')}</div>
          ${t.shopPhone ? `<div style="font-size:10.5px;color:#475569;">هاتف / واتساب: ${esc(t.shopPhone)}</div>` : ''}
        </div>
      </div>
      <div class="tkt-badge">${esc(t.ticketNumber)}</div>
    </div>

    <table>
      <tr><td class="lbl">اسم العميل</td><td><strong>${esc(t.customerName)}</strong></td><td class="lbl">تاريخ الطلب</td><td>${esc(t.date)}</td></tr>
      <tr><td class="lbl">رقم الهاتف</td><td>${esc(t.customerPhone || '—')}</td><td class="lbl">حالة الطلب</td><td><strong>${esc(t.status)}</strong></td></tr>
      ${t.shippingAddress || t.fabricType ? `<tr><td class="lbl">العنوان</td><td>${esc(t.shippingAddress || '—')}</td><td class="lbl">الشحن</td><td>${esc(t.fabricType || '—')}</td></tr>` : ''}
    </table>

    <table>
      <thead>
        <tr>
          <th>المنتج / اللون</th>
          <th style="text-align:center;">الكمية</th>
          <th style="text-align:center;">سعر الوحدة</th>
          <th style="text-align:center;">الإجمالي</th>
        </tr>
      </thead>
      <tbody>${itemsRowsHtml}</tbody>
    </table>

    <div class="money-grid">
      <div class="money-box">
        <div class="money-lbl">المنتجات</div>
        <div class="money-val">${subtotal.toLocaleString('en-US')} ج.م</div>
      </div>
      <div class="money-box">
        <div class="money-lbl">الشحن</div>
        <div class="money-val">${shipping.toLocaleString('en-US')} ج.م</div>
      </div>
      <div class="money-box">
        <div class="money-lbl">المدفوع (${esc(t.paymentMethod || '—')})</div>
        <div class="money-val" style="color:#059669;">${paid.toLocaleString('en-US')} ج.م</div>
      </div>
      <div class="money-box hi">
        <div class="money-lbl">المتبقي عند الاستلام</div>
        <div class="money-val" style="color:#b45309;">${remaining.toLocaleString('en-US')} ج.م</div>
      </div>
    </div>

    <div class="terms">
      • الإجمالي الكلي شامل الشحن: <strong>${total.toLocaleString('en-US')} ج.م</strong><br/>
      • يُرجى مراجعة الألعاب والألوان عند الاستلام.<br/>
      • تاريخ الطباعة: ${esc(dateStr)}
    </div>

    <div class="signs">
      <span>توقيع المستلم: ....................</span>
      <span>اعتماد ${esc(brandTitle)}: ....................</span>
    </div>
  </div>
</body>
</html>`;

  const old = document.getElementById('elgenius-print-frame');
  if (old) old.remove();
  const iframe = document.createElement('iframe');
  iframe.id = 'elgenius-print-frame';
  iframe.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0;';
  iframe.srcdoc = html;
  iframe.onload = () => {
    setTimeout(() => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        window.print();
      }
    }, 250);
  };
  document.body.appendChild(iframe);
}
