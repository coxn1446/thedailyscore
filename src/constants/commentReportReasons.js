/**
 * Flag categories in the comment dialog.
 * Keep server/constants/commentReportReasons.js in step with this list.
 */

export const COMMENT_REPORT_REASONS = [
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

export const COMMENT_REPORT_OTHER = 'other';
export const COMMENT_REPORT_OTHER_MIN = 10;
