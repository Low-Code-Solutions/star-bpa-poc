package com.lcs.star.bpa.dashboard;

/**
 * The contract's status of a time sheet line, shared by the Worker page (BPA-141) and the Time sheets block (BPA-142). A Submitted line is with the stage that holds it; a line Submitted at no open
 * stage, and a Rejected line, have no contract status and are not listed (ASSUMPTION of BPA-141 and BPA-142: the contract's status list has no Rejected).
 */
final class LineStatus {

    private LineStatus() {
    }

    /** The contract status, or null when the line is not listed. {@code stage} is {@code hours_submission.stage} (null for a line with no submission). */
    static String of(String lineStatus, String stage) {
        return switch (lineStatus) {
            case "Draft", "Returned", "Approved" -> lineStatus;
            case "Submitted" -> stage == null ? null : switch (stage) {
                case "Timekeeper" -> "With Timekeeper";
                case "ProductionSupervisor" -> "With Production Supervisor";
                case "Ppc" -> "With PPC Team";
                default -> null;
            };
            default -> null;
        };
    }
}
