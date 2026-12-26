import PDFDocument from "pdfkit";
import { REPORT_DISCLAIMER } from "../data/referenceRanges.js";

const STATUS_COLORS = {
  normal: "#166534",
  low: "#a16207",
  high: "#c2410c",
  critical: "#b91c1c",
};

/**
 * Stream a clean, branded MediCare Hub lab report summary PDF to an Express response.
 */
export function streamReportPdf(res, { report, patientName }) {
  const doc = new PDFDocument({ size: "A4", margin: 48 });

  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="medicare-report-${report.id}.pdf"`
  );

  doc.pipe(res);

  // Header banner (forest green matching the app theme)
  doc.rect(0, 0, doc.page.width, 84).fill("#17584a");
  doc.fillColor("#ffffff").font("Helvetica-Bold").fontSize(22).text("MediCare Hub", 48, 24);
  doc
    .font("Helvetica")
    .fontSize(11)
    .fillColor("#d9e9e0")
    .text("Plain-Language Lab Report Summary (Rule-Based Analysis)", 48, 51);

  doc.y = 104;
  doc.fillColor("#1e293b").font("Helvetica-Bold").fontSize(12);
  doc.text(`Report #${report.id}`);
  doc.font("Helvetica").fontSize(10).fillColor("#475569");
  doc.text(`Patient: ${patientName || "Not assigned"}`);
  doc.text(`Generated: ${new Date().toLocaleString()}`);
  doc.text(`Analyzed on (UTC): ${report.createdAt}`);
  doc.moveDown(0.7);

  // Summary box
  const boxTop = doc.y;
  doc.roundedRect(48, boxTop, doc.page.width - 96, 42, 8).fill("#eef5f1");
  doc
    .fillColor("#0d3329")
    .font("Helvetica-Bold")
    .fontSize(11)
    .text(report.summary || "Lab report summary", 62, boxTop + 14, {
      width: doc.page.width - 124,
    });
  doc.y = boxTop + 56;

  // Individual test results
  doc.fillColor("#0f172a").font("Helvetica-Bold").fontSize(12).text("Detailed Results", 48);
  doc.moveDown(0.4);

  const results = Array.isArray(report.results) ? report.results : [];
  for (const r of results) {
    // Add a fresh page if near the bottom
    if (doc.y > doc.page.height - 130) {
      doc.addPage();
    }

    const rowY = doc.y;
    const statusLabel = (r.status || "normal").toUpperCase();
    const statusColor = STATUS_COLORS[r.status] || "#1e293b";

    doc
      .fillColor("#0f172a")
      .font("Helvetica-Bold")
      .fontSize(11)
      .text(`${r.name}`, 48, rowY, { continued: false });

    doc
      .fillColor(statusColor)
      .font("Helvetica-Bold")
      .fontSize(9.5)
      .text(statusLabel, doc.page.width - 140, rowY, { width: 92, align: "right" });

    doc
      .fillColor("#334155")
      .font("Helvetica")
      .fontSize(9.5)
      .text(
        `Value: ${r.value} ${r.unit}   |   Normal range: ${r.normalRange}${
          r.rangeBasis && r.rangeBasis !== "general adult" ? ` (${r.rangeBasis})` : ""
        }${r.category ? `   |   Category: ${r.category}` : ""}`,
        48,
        doc.y + 2
      );

    if (r.convertedFrom) {
      doc.fillColor("#17584a").fontSize(8.5).text(`(Converted from ${r.convertedFrom})`, 48);
    }

    doc
      .fillColor("#475569")
      .font("Helvetica")
      .fontSize(9)
      .text(r.explanation || "", 48, doc.y + 2, {
        width: doc.page.width - 96,
        lineGap: 1.5,
      });

    doc.moveDown(0.45);
    doc
      .moveTo(48, doc.y)
      .lineTo(doc.page.width - 48, doc.y)
      .lineWidth(0.5)
      .strokeColor("#cbd5e1")
      .stroke();
    doc.moveDown(0.55);
  }

  // Disclaimer footer
  if (doc.y > doc.page.height - 90) {
    doc.addPage();
  }
  doc.moveDown(0.6);
  doc
    .font("Helvetica-Oblique")
    .fontSize(8.5)
    .fillColor("#64748b")
    .text(REPORT_DISCLAIMER, 48, doc.y, { width: doc.page.width - 96 });

  doc.end();
}
