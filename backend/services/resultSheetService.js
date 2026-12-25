// SPDX-License-Identifier: MIT
import fs from "fs";
import os from "os";
import path from "path";
import PDFDocument from "pdfkit";
import Enrollment from "../models/enrollmentModel.js";
import Submission from "../models/submissionModel.js";

/**
 * Write the result sheet of an assignment as a PDF.
 * @param {object} assignment - With course and createdBy populated
 * @returns {Promise<string>} Path of the temporary file
 */
export const createResultSheet = async (assignment) => {
  // Get all enrolled students
  const enrollments = await Enrollment.find({
    course: assignment.course._id,
    status: "active",
  }).populate("student", "name email idNumber");

  // Get all submissions
  const submissions = await Submission.find({ assignment: assignment._id }).populate(
    "student",
    "name email idNumber",
  );

  const subMap = {};
  submissions.forEach((s) => {
    subMap[s.student._id.toString()] = s;
  });

  // Build result rows
  const rows = enrollments.map((e) => {
    const sub = subMap[e.student._id.toString()];
    return {
      idNumber: e.student.idNumber || "N/A",
      name: e.student.name,
      grade: sub
        ? sub.grade !== null && sub.grade !== undefined
          ? sub.grade
          : "Not Graded"
        : "Absent",
    };
  });

  // Sort by idNumber
  rows.sort((a, b) => (a.idNumber || "").localeCompare(b.idNumber || ""));

  // Calculate stats
  const gradedSubmissions = submissions.filter((s) => s.grade !== null && s.grade !== undefined);
  const highestMark =
    gradedSubmissions.length > 0 ? Math.max(...gradedSubmissions.map((s) => s.grade)) : 0;
  const lowestMark =
    gradedSubmissions.length > 0 ? Math.min(...gradedSubmissions.map((s) => s.grade)) : 0;
  const avgMark =
    gradedSubmissions.length > 0
      ? (gradedSubmissions.reduce((sum, s) => sum + s.grade, 0) / gradedSubmissions.length).toFixed(
          2,
        )
      : 0;

  // Generate PDF
  const tmpFile = path.join(os.tmpdir(), `result_${assignment._id}_${Date.now()}.pdf`);
  const doc = new PDFDocument({ margin: 50, size: "A4" });
  const stream = fs.createWriteStream(tmpFile);
  doc.pipe(stream);

  const pageWidth = 595.28;
  const pageHeight = 841.89;
  const margin = 50;
  const contentWidth = pageWidth - margin * 2;

  // Colors
  const primaryColor = "#1565C0";
  const darkColor = "#0D47A1";
  const headerBg = "#1565C0";
  const headerText = "#FFFFFF";
  const lightBg = "#E3F2FD";
  const accentColor = "#FF6F00";
  const borderColor = "#BBDEFB";
  const textDark = "#212121";
  const textMuted = "#616161";

  // ─── Helper: draw horizontal rule ───
  const drawLine = (yPos, color = borderColor) => {
    doc
      .moveTo(margin, yPos)
      .lineTo(pageWidth - margin, yPos)
      .strokeColor(color)
      .lineWidth(1)
      .stroke();
  };

  // ─── Header Banner ───
  doc.rect(0, 0, pageWidth, 100).fill(headerBg);
  doc.rect(0, 100, pageWidth, 4).fill(accentColor);

  doc.fontSize(22).font("Helvetica-Bold").fill(headerText);
  doc.text("RESULT SHEET", margin, 25, { align: "center", width: contentWidth });
  doc.fontSize(11).font("Helvetica").fill("#BBDEFB");
  doc.text("Student Aid — Academic Performance Report", margin, 55, {
    align: "center",
    width: contentWidth,
  });
  doc.fontSize(9).fill("#90CAF5");
  doc.text(
    `Generated: ${new Date().toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" })}`,
    margin,
    75,
    { align: "center", width: contentWidth },
  );

  let y = 120;

  // ─── Course & Assignment Info Box ───
  doc.roundedRect(margin, y, contentWidth, 80, 5).fill(lightBg);
  doc.roundedRect(margin, y, contentWidth, 80, 5).strokeColor(borderColor).lineWidth(1).stroke();

  doc.fontSize(13).font("Helvetica-Bold").fill(darkColor);
  doc.text(
    assignment.course.courseNo + " — " + assignment.course.courseTitle,
    margin + 15,
    y + 10,
    { width: contentWidth - 30 },
  );
  doc.fontSize(10).font("Helvetica").fill(textDark);
  doc.text(`Assignment: ${assignment.title}`, margin + 15, y + 30, { width: contentWidth - 30 });
  const infoLine = [];
  infoLine.push(`Total Marks: ${assignment.totalMarks}`);
  if (assignment.dueDate) {
    infoLine.push(
      `Due: ${new Date(assignment.dueDate).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" })}`,
    );
  }
  infoLine.push(`Instructor: ${assignment.createdBy?.name || "N/A"}`);
  doc.fontSize(9).fill(textMuted);
  doc.text(infoLine.join("   |   "), margin + 15, y + 50, { width: contentWidth - 30 });

  y += 100;

  // ─── Summary Statistics Cards ───
  const statBoxWidth = (contentWidth - 30) / 4;
  const stats = [
    { label: "Enrolled", value: enrollments.length, color: "#1565C0" },
    { label: "Submitted", value: submissions.length, color: "#2E7D32" },
    { label: "Absent", value: enrollments.length - submissions.length, color: "#E65100" },
    { label: "Graded", value: gradedSubmissions.length, color: "#6A1B9A" },
  ];

  stats.forEach((stat, i) => {
    const x = margin + i * (statBoxWidth + 10);
    doc.roundedRect(x, y, statBoxWidth, 50, 4).fill("#FAFAFA");
    doc.roundedRect(x, y, statBoxWidth, 50, 4).strokeColor(stat.color).lineWidth(1.5).stroke();
    doc.fontSize(18).font("Helvetica-Bold").fill(stat.color);
    doc.text(String(stat.value), x, y + 8, { width: statBoxWidth, align: "center" });
    doc.fontSize(8).font("Helvetica").fill(textMuted);
    doc.text(stat.label, x, y + 32, { width: statBoxWidth, align: "center" });
  });

  y += 65;

  // ─── Performance Metrics ───
  const metricsBoxW = (contentWidth - 20) / 3;
  const metrics = [
    { label: "Highest Mark", value: highestMark },
    { label: "Lowest Mark", value: lowestMark },
    { label: "Average Mark", value: avgMark },
  ];
  metrics.forEach((m, i) => {
    const x = margin + i * (metricsBoxW + 10);
    doc.roundedRect(x, y, metricsBoxW, 35, 3).fill("#FFF3E0");
    doc.roundedRect(x, y, metricsBoxW, 35, 3).strokeColor("#FFB74D").lineWidth(0.5).stroke();
    doc.fontSize(12).font("Helvetica-Bold").fill(accentColor);
    doc.text(String(m.value), x + 10, y + 6, { width: metricsBoxW - 20 });
    doc.fontSize(8).font("Helvetica").fill(textMuted);
    doc.text(m.label, x + 10, y + 22, { width: metricsBoxW - 20 });
  });

  y += 50;
  drawLine(y, primaryColor);
  y += 10;

  // ─── Results Table ───
  const colWidths = { serial: 30, id: 90, name: 260, mark: 115 };
  const tableStartX = margin;
  const rowHeight = 22;

  const drawTableHeader = (yPos) => {
    doc.rect(tableStartX, yPos, contentWidth, rowHeight + 4).fill(headerBg);
    doc.fontSize(9).font("Helvetica-Bold").fill(headerText);
    let x = tableStartX + 8;
    doc.text("#", x, yPos + 6, { width: colWidths.serial });
    x += colWidths.serial;
    doc.text("Student ID", x, yPos + 6, { width: colWidths.id });
    x += colWidths.id;
    doc.text("Student Name", x, yPos + 6, { width: colWidths.name });
    x += colWidths.name;
    doc.text("Mark", x, yPos + 6, { width: colWidths.mark, align: "center" });
    return yPos + rowHeight + 4;
  };

  y = drawTableHeader(y);

  doc.font("Helvetica").fontSize(9).fill(textDark);

  rows.forEach((row, i) => {
    // Page break if needed
    if (y > pageHeight - 80) {
      // Footer on current page
      doc.fontSize(7).fill(textMuted);
      doc.text(`Page ${doc.bufferedPageRange().count}`, margin, pageHeight - 30, {
        width: contentWidth,
        align: "center",
      });
      doc.addPage();
      y = 30;
      // Banner stripe on continuation page
      doc.rect(0, 0, pageWidth, 4).fill(primaryColor);
      y = 15;
      y = drawTableHeader(y);
      doc.font("Helvetica").fontSize(9);
    }

    // Alternate row colors
    const rowBg = i % 2 === 0 ? "#FFFFFF" : lightBg;
    doc.rect(tableStartX, y, contentWidth, rowHeight).fill(rowBg);

    // Row borders
    doc
      .rect(tableStartX, y, contentWidth, rowHeight)
      .strokeColor(borderColor)
      .lineWidth(0.5)
      .stroke();

    doc.fill(textDark);
    let x = tableStartX + 8;
    doc.text(String(i + 1), x, y + 5, { width: colWidths.serial });
    x += colWidths.serial;
    doc.font("Courier").text(String(row.idNumber), x, y + 5, { width: colWidths.id });
    x += colWidths.id;
    doc.font("Helvetica").text(row.name, x, y + 5, { width: colWidths.name });
    x += colWidths.name;

    // Mark with color coding
    const markStr = String(row.grade);
    if (row.grade === "Absent") {
      doc
        .font("Helvetica-Bold")
        .fill("#D32F2F")
        .text(markStr, x, y + 5, { width: colWidths.mark, align: "center" });
    } else if (row.grade === "Not Graded") {
      doc
        .font("Helvetica")
        .fill(textMuted)
        .text(markStr, x, y + 5, { width: colWidths.mark, align: "center" });
    } else {
      const pct = (Number(row.grade) / assignment.totalMarks) * 100;
      const markColor = pct >= 80 ? "#2E7D32" : pct >= 50 ? "#F57F17" : "#D32F2F";
      doc
        .font("Helvetica-Bold")
        .fill(markColor)
        .text(`${markStr} / ${assignment.totalMarks}`, x, y + 5, {
          width: colWidths.mark,
          align: "center",
        });
    }

    doc.font("Helvetica").fill(textDark);
    y += rowHeight;
  });

  // Bottom border of table
  drawLine(y, primaryColor);

  // ─── Footer ───
  y += 15;
  doc.rect(0, pageHeight - 40, pageWidth, 40).fill("#F5F5F5");
  doc.rect(0, pageHeight - 40, pageWidth, 1).fill(primaryColor);
  doc.fontSize(7).fill(textMuted);
  doc.text("This is a system-generated document from Student Aid.", margin, pageHeight - 30, {
    width: contentWidth / 2,
  });
  doc.text(`Page ${doc.bufferedPageRange().count}`, margin, pageHeight - 30, {
    width: contentWidth,
    align: "right",
  });

  doc.end();

  await new Promise((resolve, reject) => {
    stream.on("finish", resolve);
    stream.on("error", reject);
  });

  return tmpFile;
};
