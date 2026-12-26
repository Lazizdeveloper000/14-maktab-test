import type { QaydnomaReport } from "./exam-logic";

export type QaydnomaMeta = {
  schoolName: string;
  classLabel: string;
  subjectName: string;
  termLabel: string;
  groupLabel: string;
  teacherName: string;
  oibdoName: string;
  metodName: string;
};

let cachedFonts: { regular: string; bold: string } | null = null;

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  const chunkSize = 0x8000;
  let binary = "";
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function loadSerifFonts(): Promise<{ regular: string; bold: string }> {
  if (cachedFonts) return cachedFonts;
  const [regRes, boldRes] = await Promise.all([
    fetch("/fonts/DejaVuSerif.ttf"),
    fetch("/fonts/DejaVuSerif-Bold.ttf"),
  ]);
  if (!regRes.ok || !boldRes.ok) {
    throw new Error("PDF shriftlarini yuklab bo‘lmadi");
  }
  const [regBuf, boldBuf] = await Promise.all([regRes.arrayBuffer(), boldRes.arrayBuffer()]);
  cachedFonts = {
    regular: arrayBufferToBase64(regBuf),
    bold: arrayBufferToBase64(boldBuf),
  };
  return cachedFonts;
}

export function formatClassLabel(raw: string): string {
  const trimmed = raw.trim();
  const m = trimmed.match(/^(\d{1,2})\s*[-–]?\s*([A-Za-zА-Яа-яЁёЎўҚқҒғҲҳ0-9]+)$/);
  if (m) return `${m[1]}-"${m[2]!.toUpperCase()}"`;
  return trimmed;
}

function fmtNum(n: number): string {
  if (!Number.isFinite(n)) return "0";
  return Number.isInteger(n) ? String(n) : String(Math.round(n * 10) / 10);
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function buildTitleText(meta: QaydnomaMeta): string {
  const cls = formatClassLabel(meta.classLabel);
  return `${meta.schoolName.trim()} ${cls} sinf o‘quvchilarining ${meta.subjectName.trim()} fanidan ${meta.termLabel.trim()} QAYDNOMASI .`;
}

export async function downloadQaydnomaPdf(report: QaydnomaReport, meta: QaydnomaMeta) {
  const [{ jsPDF }, { default: autoTable }, fonts] = await Promise.all([
    import("jspdf"),
    import("jspdf-autotable"),
    loadSerifFonts(),
  ]);

  const doc = new jsPDF({ orientation: "landscape", unit: "mm", format: "a4" });
  doc.addFileToVFS("DejaVuSerif.ttf", fonts.regular);
  doc.addFont("DejaVuSerif.ttf", "DejaVuSerif", "normal");
  doc.addFileToVFS("DejaVuSerif-Bold.ttf", fonts.bold);
  doc.addFont("DejaVuSerif-Bold.ttf", "DejaVuSerif", "bold");

  const pageWidth = doc.internal.pageSize.getWidth();
  const title = buildTitleText(meta);

  doc.setFont("DejaVuSerif", "bold");
  doc.setFontSize(10);
  doc.text(title, pageWidth / 2, 13, { align: "center", maxWidth: pageWidth - 20 });

  let tableStartY = 17;
  if (meta.groupLabel.trim()) {
    doc.setFontSize(9.5);
    doc.text(meta.groupLabel.trim(), pageWidth / 2, 18, { align: "center" });
    tableStartY = 21;
  }

  const qCount = report.questions.length;
  const headRow1 = [
    { content: "№", rowSpan: 2, styles: { halign: "center" as const, valign: "middle" as const } },
    {
      content: "O‘quvchining ismi familiyasi",
      rowSpan: 2,
      styles: { halign: "center" as const, valign: "middle" as const },
    },
    {
      content: "JAMI",
      rowSpan: 2,
      styles: {
        halign: "center" as const,
        valign: "middle" as const,
        fillColor: [250, 204, 21] as [number, number, number],
      },
    },
    ...report.questions.map((q) => ({
      content: `${q.number}-\n${q.level}`,
      styles: { halign: "center" as const, valign: "middle" as const },
    })),
    {
      content: `Bilish\n${fmtNum(report.levelMax.B)}-ball`,
      rowSpan: 2,
      styles: { halign: "center" as const, valign: "middle" as const },
    },
    {
      content: `Qo‘llash\n${fmtNum(report.levelMax.Q)}-ball`,
      rowSpan: 2,
      styles: { halign: "center" as const, valign: "middle" as const },
    },
    {
      content: `Mulohaza\n${fmtNum(report.levelMax.M)}-ball`,
      rowSpan: 2,
      styles: { halign: "center" as const, valign: "middle" as const },
    },
    {
      content: `Har bir variant ${report.totalQuestions} ta\nsavoldan iborat,\njami ${fmtNum(report.maxScore)} ball`,
      rowSpan: 2,
      styles: { halign: "center" as const, valign: "middle" as const, fontSize: 6.2 },
    },
  ];

  const headRow2 = report.questions.map((q) => ({
    content: fmtNum(q.points),
    styles: { halign: "center" as const, valign: "middle" as const, fontSize: 6.8 },
  }));

  const body = report.rows.map((r) => [
    String(r.index),
    r.fullName,
    fmtNum(r.totalScore),
    ...r.questionScores.map((s) => fmtNum(s)),
    fmtNum(r.levelScores.B),
    fmtNum(r.levelScores.Q),
    fmtNum(r.levelScores.M),
    fmtNum(r.totalScore),
  ]);

  // Fit cleanly across 281mm usable width (A4 landscape 297mm - 16mm margins)
  const usableWidth = pageWidth - 16;
  const fixedNo = 7;
  const fixedName = 48;
  const fixedJami = 11;
  const fixedBilish = 14;
  const fixedQollash = 15;
  const fixedMulohaza = 16;
  const fixedFinal = 24;
  const remaining = Math.max(40, usableWidth - (fixedNo + fixedName + fixedJami + fixedBilish + fixedQollash + fixedMulohaza + fixedFinal));
  const qColWidth = qCount > 0 ? Math.min(11, remaining / qCount) : 10;

  const columnStyles: Record<number, { cellWidth?: number; halign?: "left" | "center"; fontStyle?: "bold" | "normal"; fillColor?: [number, number, number] }> = {
    0: { cellWidth: fixedNo, halign: "center" },
    1: { cellWidth: fixedName, halign: "left" },
    2: { cellWidth: fixedJami, halign: "center", fontStyle: "bold", fillColor: [254, 240, 138] },
  };
  for (let i = 0; i < qCount; i++) {
    columnStyles[3 + i] = { cellWidth: qColWidth, halign: "center" };
  }
  columnStyles[3 + qCount] = { cellWidth: fixedBilish, halign: "center", fontStyle: "bold" };
  columnStyles[4 + qCount] = { cellWidth: fixedQollash, halign: "center", fontStyle: "bold" };
  columnStyles[5 + qCount] = { cellWidth: fixedMulohaza, halign: "center", fontStyle: "bold" };
  columnStyles[6 + qCount] = { cellWidth: fixedFinal, halign: "center", fontStyle: "bold" };

  autoTable(doc, {
    startY: tableStartY,
    margin: { left: 8, right: 8, bottom: 10 },
    theme: "grid",
    head: [headRow1, headRow2],
    body,
    styles: {
      font: "DejaVuSerif",
      fontSize: qCount > 20 ? 5.8 : 7,
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.2,
      cellPadding: { top: 1.4, right: 1, bottom: 1.4, left: 1 },
      overflow: "linebreak",
    },
    headStyles: {
      font: "DejaVuSerif",
      fontStyle: "bold",
      fontSize: qCount > 20 ? 5.8 : 6.8,
      fillColor: [243, 244, 246],
      textColor: [0, 0, 0],
      lineColor: [0, 0, 0],
      lineWidth: 0.2,
    },
    columnStyles,
  });

  const finalY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? 150) + 8;
  const sigY = finalY > 180 ? (doc.addPage(), 18) : finalY;

  doc.setFont("DejaVuSerif", "bold");
  doc.setFontSize(8.5);
  const labelX = 14;
  const valueX = 78;
  const subjectLabel = meta.subjectName.trim().replace(/\s+va\s+AT$/i, "") || "Fan";
  doc.text(`${subjectLabel} fani o‘qituvchisi:`, labelX, sigY);
  doc.text(meta.teacherName.trim() || "________________", valueX, sigY);

  doc.text("O‘IBDO‘:", labelX, sigY + 7);
  doc.text(meta.oibdoName.trim() || "________________", valueX, sigY + 7);

  doc.text("Metod birlashma rahbari:", labelX, sigY + 14);
  doc.text(meta.metodName.trim() || "________________", valueX, sigY + 14);

  const safeClass = meta.classLabel.trim().replace(/[^a-zA-Z0-9_-]/g, "") || "sinf";
  doc.save(`${safeClass}_qaydnoma.pdf`);
}

export function printQaydnomaHtml(report: QaydnomaReport, meta: QaydnomaMeta) {
  const title = buildTitleText(meta);
  const subjectLabel = meta.subjectName.trim().replace(/\s+va\s+AT$/i, "") || "Fan";
  const win = window.open("", "_blank", "width=1200,height=800");
  if (!win) {
    throw new Error("Brauzer yangi oynani blokladi. Pop-up ruxsatini yoqing yoki PDF yuklab olish tugmasini bosing.");
  }

  const qHeaders = report.questions
    .map((q) => `<th>${q.number}-<br/>${escapeHtml(q.level)}</th>`)
    .join("");
  const qPoints = report.questions.map((q) => `<th>${fmtNum(q.points)}</th>`).join("");
  const rowsHtml = report.rows
    .map(
      (r) => `<tr>
        <td class="c">${r.index}</td>
        <td class="l">${escapeHtml(r.fullName)}</td>
        <td class="c jami">${fmtNum(r.totalScore)}</td>
        ${r.questionScores.map((s) => `<td class="c">${fmtNum(s)}</td>`).join("")}
        <td class="c b">${fmtNum(r.levelScores.B)}</td>
        <td class="c b">${fmtNum(r.levelScores.Q)}</td>
        <td class="c b">${fmtNum(r.levelScores.M)}</td>
        <td class="c b">${fmtNum(r.totalScore)}</td>
      </tr>`,
    )
    .join("");

  win.document.write(`<!doctype html>
<html lang="uz">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(meta.classLabel)} Qaydnoma</title>
  <style>
    @page { size: A4 landscape; margin: 8mm; }
    body { font-family: "Times New Roman", "DejaVu Serif", serif; color: #000; margin: 0; padding: 8px; }
    h1 { font-size: 13px; text-align: center; margin: 0 0 4px; }
    h2 { font-size: 12px; text-align: center; margin: 0 0 8px; }
    table { width: 100%; border-collapse: collapse; font-size: 10px; }
    th, td { border: 1px solid #000; padding: 3px 4px; }
    th { background: #f3f4f6; text-align: center; font-weight: bold; }
    .c { text-align: center; }
    .l { text-align: left; white-space: nowrap; }
    .b { font-weight: bold; }
    .jami-h { background: #facc15 !important; }
    .jami { background: #fef08a !important; font-weight: bold; }
    .sigs { margin-top: 14px; font-size: 11px; font-weight: bold; line-height: 1.9; }
    .sigs div { display: flex; gap: 40px; }
    .sigs span:first-child { width: 220px; }
    @media print {
      body { -webkit-print-color-adjust: exact; print-color-adjust: exact; padding: 0; }
    }
  </style>
</head>
<body>
  <h1>${escapeHtml(title)}</h1>
  ${meta.groupLabel.trim() ? `<h2>${escapeHtml(meta.groupLabel.trim())}</h2>` : ""}
  <table>
    <thead>
      <tr>
        <th rowspan="2">№</th>
        <th rowspan="2">O‘quvchining ismi familiyasi</th>
        <th rowspan="2" class="jami-h">JAMI</th>
        ${qHeaders}
        <th rowspan="2">Bilish<br/>${fmtNum(report.levelMax.B)}-ball</th>
        <th rowspan="2">Qo‘llash<br/>${fmtNum(report.levelMax.Q)}-ball</th>
        <th rowspan="2">Mulohaza<br/>${fmtNum(report.levelMax.M)}-ball</th>
        <th rowspan="2" style="width:95px;font-size:9px">Har bir variant ${report.totalQuestions} ta savoldan iborat, jami ${fmtNum(report.maxScore)} ball</th>
      </tr>
      <tr>${qPoints}</tr>
    </thead>
    <tbody>${rowsHtml}</tbody>
  </table>
  <div class="sigs">
    <div><span>${escapeHtml(subjectLabel)} fani o‘qituvchisi:</span><span>${escapeHtml(meta.teacherName.trim() || "________________")}</span></div>
    <div><span>O‘IBDO‘:</span><span>${escapeHtml(meta.oibdoName.trim() || "________________")}</span></div>
    <div><span>Metod birlashma rahbari:</span><span>${escapeHtml(meta.metodName.trim() || "________________")}</span></div>
  </div>
  <script>window.onload = function () { setTimeout(function () { window.print(); }, 250); };</script>
</body>
</html>`);
  win.document.close();
}
