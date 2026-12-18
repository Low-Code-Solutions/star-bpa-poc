package com.lcs.star.bpa.fms;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.UncheckedIOException;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.List;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.DataFormat;
import org.apache.poi.ss.usermodel.Font;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;

/**
 * BPA-148 (Ahsan, 16 Dec 2026): four columns at the right of Hrs say which Work Pack the hours belong to and how they stand: {@code Workpack number}; {@code Estimated Hrs}, the Worker's
 * estimated hours on that Work Pack (the assignment, as the hour journal line holds it; blank when the line has none); {@code Booked Hrs}, the Worker's hours booked on it up to the
 * week ending in any status but Rejected; {@code Approved Hrs}, those of them Approved. ASSUMPTION: no STAR document names the figures; the three are per Worker and Work Pack, not per line (Hrs is the line).
 *
 * <p>Writes one weekly FMS hours file (BPA-58; E2-08) in the layout of {@code templates/fms-hours-export-template.xlsx}: sheet {@code FMS Hours}, header in
 * row 1, one row per Approved line. The layout is the Epic 2 working assumption until STAR sends its FMS upload template. Date is text {@code dd/MM/yyyy}
 * (as the demo file); Hrs is a number shown to 2 decimals (plan Q10). A blank Cost Centre or CBS is a blank cell, not an empty string (D40). The rows
 * come in the order to be written (Date, Badge No., Project, Activity); the writer does not sort. Pure, so a unit test covers it.
 */
public final class FmsHoursFileWriter {

    public static final String SHEET = "FMS Hours";
    public static final List<String> HEADER = List.of("Type", "Date", "Badge No.", "Employment Type", "Project", "Activity", "Cost Centre", "CBS",
            "CBS Cost Centre", "Hrs", "Workpack number", "Estimated Hrs", "Booked Hrs", "Approved Hrs");

    static final String TYPE = "FMS"; // ASSUMPTION (FRD-5-3 §5.3.8 "Timesheet Category")
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("dd/MM/yyyy");

    /** One line of the file; {@code costCentre} and {@code cbs} are null when the source has none. */
    public record FmsRow(LocalDate workDate, String badgeNo, boolean agency, String project, String activity, String costCentre, String cbs,
            String cbsCostCentre, BigDecimal hours, String workpackNumber, BigDecimal estimatedHours, BigDecimal bookedHours, BigDecimal approvedHours) {
    }

    private FmsHoursFileWriter() {
    }

    private static void number(Row line, int column, BigDecimal value, CellStyle style) {
        if (value != null) { // a blank cell, not 0, when the figure is unknown (as Cost Centre and CBS)
            line.createCell(column).setCellValue(value.setScale(2, java.math.RoundingMode.HALF_UP).doubleValue());
            line.getCell(column).setCellStyle(style);
        }
    }

    public static byte[] write(List<FmsRow> rows) {
        try (XSSFWorkbook book = new XSSFWorkbook(); ByteArrayOutputStream out = new ByteArrayOutputStream()) {
            Sheet sheet = book.createSheet(SHEET);
            Font bold = book.createFont();
            bold.setBold(true);
            CellStyle header = book.createCellStyle();
            header.setFont(bold);
            DataFormat formats = book.createDataFormat();
            CellStyle hours = book.createCellStyle();
            hours.setDataFormat(formats.getFormat("0.00"));
            Row head = sheet.createRow(0);
            for (int c = 0; c < HEADER.size(); c++) {
                head.createCell(c).setCellValue(HEADER.get(c));
                head.getCell(c).setCellStyle(header);
                sheet.setColumnWidth(c, 14 * 256);
            }
            sheet.setColumnWidth(7, 19 * 256);
            sheet.setColumnWidth(10, 17 * 256);
            int r = 1;
            for (FmsRow row : rows) {
                Row line = sheet.createRow(r++);
                line.createCell(0).setCellValue(TYPE);
                line.createCell(1).setCellValue(row.workDate().format(DATE));
                line.createCell(2).setCellValue(row.badgeNo());
                line.createCell(3).setCellValue(row.agency() ? "Agency" : "Direct");
                line.createCell(4).setCellValue(row.project());
                line.createCell(5).setCellValue(row.activity());
                if (row.costCentre() != null) {
                    line.createCell(6).setCellValue(row.costCentre());
                }
                if (row.cbs() != null) {
                    line.createCell(7).setCellValue(row.cbs());
                }
                line.createCell(8).setCellValue(row.cbsCostCentre());
                line.createCell(9).setCellValue(row.hours().setScale(2, java.math.RoundingMode.HALF_UP).doubleValue());
                line.getCell(9).setCellStyle(hours);
                if (row.workpackNumber() != null) {
                    line.createCell(10).setCellValue(row.workpackNumber());
                }
                number(line, 11, row.estimatedHours(), hours);
                number(line, 12, row.bookedHours(), hours);
                number(line, 13, row.approvedHours(), hours);
            }
            book.write(out);
            return out.toByteArray();
        } catch (IOException e) {
            throw new UncheckedIOException("The FMS hours file could not be written", e);
        }
    }
}
