import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join } from "node:path";
import PDFDocument from "pdfkit";

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, "..");
const srcMd = join(root, "artifacts", "AUDIT_REPORT.md");
const outPdf = join(root, "artifacts", "AUDIT_REPORT.new.pdf");

const md = readFileSync(srcMd, "utf8");

const doc = new PDFDocument({
  size: "A4",
  margins: { top: 56, bottom: 56, left: 56, right: 56 },
  info: { Title: "HRAssistant — Audit Report", Author: "HRAssistant" },
});

const chunks = [];
doc.on("data", (c) => chunks.push(c));
doc.on("end", () => {
  writeFileSync(outPdf, Buffer.concat(chunks));
  console.log(`wrote ${outPdf} (${Buffer.concat(chunks).length} bytes)`);
});

const regular = "Helvetica";
const bold = "Helvetica-Bold";
const italic = "Helvetica-Oblique";
const mono = "Courier";

const pageWidth = doc.page.width - doc.page.margins.left - doc.page.margins.right;

function inline(text, opts = {}) {
  const font = opts.font || regular;
  const size = opts.size || 10.5;
  const color = opts.color || "#111";
  doc.font(font).fontSize(size).fillColor(color);
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*|\[[^\]]+\]\([^)]+\))/);
  for (const part of parts) {
    if (!part) continue;
    if (part.startsWith("**") && part.endsWith("**")) {
      doc.font(bold).fontSize(size).fillColor(color).text(part.slice(2, -2), { continued: true });
    } else if (part.startsWith("`") && part.endsWith("`")) {
      doc.font(mono).fontSize(size - 0.5).fillColor("#b00040").text(part.slice(1, -1), { continued: true });
    } else if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      doc.font(italic).fontSize(size).fillColor(color).text(part.slice(1, -1), { continued: true });
    } else if (part.startsWith("[") && part.includes("](")) {
      const m = part.match(/^\[([^\]]+)\]\(([^)]+)\)$/);
      const label = m ? m[1] : part;
      doc.font(font).fontSize(size).fillColor("#0a53c8").text(label, { continued: true, link: m ? m[2] : undefined });
    } else {
      doc.font(font).fontSize(size).fillColor(color).text(part, { continued: true });
    }
  }
  doc.text("", { continued: false });
}

const lines = md.split(/\r?\n/);
let i = 0;
let inCode = false;
let codeBuf = [];
let inList = false;

function flushCode() {
  if (!codeBuf.length) return;
  doc.font(mono).fontSize(8.5).fillColor("#0a0a0a");
  doc.rect(doc.x, doc.y, pageWidth, 1).fill("#e6e6e6");
  doc.moveDown(2);
  for (const cl of codeBuf) {
    doc.font(mono).fontSize(8.5).fillColor("#0a0a0a").text(cl || " ", { lineBreak: true });
  }
  doc.moveDown(2);
  codeBuf = [];
}

while (i < lines.length) {
  const line = lines[i];

  if (line.startsWith("```")) {
    if (inCode) {
      flushCode();
      inCode = false;
    } else {
      inCode = true;
      codeBuf = [];
    }
    i++;
    continue;
  }
  if (inCode) {
    codeBuf.push(line);
    i++;
    continue;
  }

  if (/^#{1,6}\s/.test(line)) {
    flushCode();
    if (inList) { doc.moveDown(2); inList = false; }
    const level = line.match(/^#+/)[0].length;
    const text = line.replace(/^#{1,6}\s/, "").replace(/`/g, "");
    const sizeMap = { 1: 20, 2: 15.5, 3: 12.5, 4: 11, 5: 10.5, 6: 10 };
    const size = sizeMap[level] || 10;
    doc.moveDown(level <= 2 ? 6 : 4);
    doc.font(level <= 2 ? bold : bold).fontSize(size).fillColor(level <= 2 ? "#0a2540" : "#1a1a1a").text(text);
    if (level <= 2) {
      doc.moveDown(1);
      doc.moveTo(doc.x, doc.y).lineTo(doc.x + pageWidth, doc.y).strokeColor("#d0d0d0").lineWidth(0.5).stroke();
    }
    doc.moveDown(2);
    i++;
    continue;
  }

  if (/^[-*+]\s/.test(line)) {
    flushCode();
    const text = line.replace(/^[-*+]\s/, "");
    doc.moveDown(1.5);
    doc.font(regular).fontSize(10.5).fillColor("#111");
    const bulletX = doc.x;
    doc.text("•  ", { continued: true });
    inline(text, { size: 10.5 });
    inList = true;
    i++;
    continue;
  }

  if (/^\d+\.\s/.test(line)) {
    flushCode();
    const num = line.match(/^(\d+)\./)[1];
    const text = line.replace(/^\d+\.\s/, "");
    doc.moveDown(1.5);
    doc.font(regular).fontSize(10.5).fillColor("#111");
    doc.text(`${num}.  `, { continued: true });
    inline(text, { size: 10.5 });
    inList = true;
    i++;
    continue;
  }

  if (/^---+$/.test(line.trim())) {
    flushCode();
    if (inList) { doc.moveDown(2); inList = false; }
    doc.moveDown(4);
    doc.moveTo(doc.x, doc.y).lineTo(doc.x + pageWidth, doc.y).strokeColor("#cfcfcf").lineWidth(0.8).stroke();
    doc.moveDown(4);
    i++;
    continue;
  }

  if (line.trim() === "") {
    flushCode();
    if (inList) { doc.moveDown(2); inList = false; } else { doc.moveDown(3); }
    i++;
    continue;
  }

  if (/^\|/.test(line)) {
    flushCode();
    if (inList) { doc.moveDown(2); inList = false; }
    doc.font(mono).fontSize(8.5).fillColor("#333");
    doc.text(line.replace(/\|/g, " | ").replace(/^\s+\|\s+/, "| "), { lineBreak: true });
    i++;
    continue;
  }

  flushCode();
  if (inList) { doc.moveDown(2); inList = false; }
  doc.moveDown(2);
  inline(line, { size: 10.5 });
  i++;
}

flushCode();
doc.end();