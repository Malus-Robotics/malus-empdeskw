// src/app/dashboard/expense/claimPdf.ts
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";

// The built-in PDF fonts have no ₹ glyph, so amounts use "Rs."
const rs = (n: number) => `Rs. ${n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const day = (d: string) =>
  d ? new Date(d).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" }) : "-";

const BLUE: [number, number, number] = [0, 70, 166];

// Logo lives in /public. The PDF is still created if it cannot be loaded.
function loadLogo(): Promise<HTMLImageElement | null> {
  return new Promise(resolve => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = "/malus-logo1.png";
  });
}

async function startDoc(title: string, details: string[][]) {
  const doc = new jsPDF();
  const logo = await loadLogo();
  if (logo) doc.addImage(logo, "PNG", 14, 10, 45, 45 * (logo.height / logo.width));
  doc.setFont("helvetica", "bold").setFontSize(16).setTextColor(...BLUE).text(title, 196, 19, { align: "right" });
  doc.setFont("helvetica", "normal").setFontSize(9).setTextColor(110).text(`Generated on ${day(new Date().toISOString())}`, 196, 25, { align: "right" });
  doc.setDrawColor(...BLUE).setLineWidth(0.7).line(14, 31, 196, 31);
  autoTable(doc, {
    startY: 35,
    theme: "plain",
    styles: { fontSize: 10, cellPadding: 1.5 },
    columnStyles: { 0: { fontStyle: "bold", cellWidth: 40 } },
    body: details,
  });
  return doc;
}

const lastY = (doc: jsPDF): number => (doc as any).lastAutoTable.finalY;

const tableStyle = {
  styles: { fontSize: 9, cellPadding: 2.5 },
  headStyles: { fillColor: BLUE },
  footStyles: { fillColor: [240, 244, 252] as [number, number, number], textColor: 20 },
  alternateRowStyles: { fillColor: [248, 249, 252] as [number, number, number] },
};

function finish(doc: jsPDF, file: string, info: PdfInfo) {
  let y = lastY(doc) + 30;
  if (y > 262) { doc.addPage(); y = 40; }
  doc.setFontSize(10).setTextColor(20).setDrawColor(150).setLineWidth(0.2);
  const signers = [["Employee", info.employeeName], ["Supervisor", info.supervisor], ["HOD", info.hod]];
  signers.forEach(([role, name], i) => {
    const x = 14 + i * 64;
    doc.line(x, y, x + 54, y);
    doc.text(name || "", x, y + 5, { maxWidth: 54 });
    doc.text(`${role} signature`, x, y + 15);
  });

  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(8).setTextColor(130);
    doc.text("Malus Robotics", 14, 290);
    doc.text(`Page ${i} of ${pages}`, 196, 290, { align: "right" });
  }
  doc.save(file);
}

export interface PdfItem { date: string; description: string; category: string; amount: number; }

export interface PdfInfo {
  projectCode: string; projectName: string; employeeName: string; employeeId: string;
  hod: string; supervisor: string; advance: number;
  startDate: string; endDate: string; site: string; customer: string;
}

export async function downloadProjectPdf(items: PdfItem[], info: PdfInfo) {
  const doc = await startDoc("Expense Statement", [
    ["Project code", info.projectCode || "-"],
    ["Project name", info.projectName || "-"],
    ["Customer name", info.customer],
    ["Site location", info.site],
    ["Expense period", `From ${day(info.startDate)} to ${day(info.endDate)}`],
    ["Employee name", info.employeeName || "-"],
    ["Employee ID", info.employeeId || "-"],
    ["HOD", info.hod],
    ["Supervisor", info.supervisor],
  ]);
  const sorted = [...items].sort((a, b) => a.date.localeCompare(b.date));
  const total = items.reduce((a, i) => a + i.amount, 0);
  const balance = total - info.advance;
  autoTable(doc, {
    ...tableStyle,
    startY: lastY(doc) + 8,
    head: [["Date", "Description", "Category", "Amount"]],
    body: sorted.map(i => [day(i.date), i.description, i.category, rs(i.amount)]),
    foot: [
      [{ content: "Total expenses", colSpan: 3 }, rs(total)],
      [{ content: "Less advance received from company", colSpan: 3 }, rs(info.advance)],
      [{ content: balance < 0 ? "To be returned to company" : "Payable to employee", colSpan: 3 }, rs(Math.abs(balance))],
    ],
    showFoot: "lastPage",
  });
  const code = (info.projectCode || "no-project").replace(/[^\w-]+/g, "-");
  finish(doc, `expenses-${code}-${info.employeeId || "me"}.pdf`, info);
}
