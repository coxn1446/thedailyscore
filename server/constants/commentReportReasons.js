/**
 * comment_reports.reason_code values.
 * Themes match App Review Guideline 1.2 for user-generated content.
 * Keep src/constants/commentReportReasons.js in step with this list.
 */

const COMMENT_REPORT_REASONS = [
  { code: 'spam_scams', label: 'Spam, scams, or misleading content' },
  { code: 'harassment_bullying', label: 'Harassment or bullying' },
  { code: 'hate_discrimination', label: 'Hate speech or discrimination' },
  { code: 'violence_threats', label: 'Violence, graphic harm, or threats' },
  { code: 'sexual_explicit', label: 'Sexually explicit material' },
  { code: 'self_harm_dangerous', label: 'Self-harm, suicide, or dangerous activities' },
  { code: 'child_safety', label: 'Child safety concerns' },
  { code: 'illegal_goods', label: 'Illegal activity or regulated goods' },
  { code: 'ip_impersonation', label: 'Impersonation, fraud, copyright, or trademark issue' },
  { code: 'age_rating', label: "Content may exceed this app's age rating" },
  { code: 'other', label: 'Something else' },
];

const COMMENT_REPORT_OTHER = 'other';
const COMMENT_REPORT_OTHER_MIN = 10;
const COMMENT_REPORT_DETAILS_MAX = 2000;

const CODES = new Set(COMMENT_REPORT_REASONS.map((row) => row.code));

const reasonLabel = (code) => COMMENT_REPORT_REASONS.find((row) => row.code === code)?.label || '';

const isReasonCode = (code) => typeof code === 'string' && CODES.has(code);

module.exports = {
  COMMENT_REPORT_REASONS,
  COMMENT_REPORT_OTHER,
  COMMENT_REPORT_OTHER_MIN,
  COMMENT_REPORT_DETAILS_MAX,
  reasonLabel,
  isReasonCode,
};
