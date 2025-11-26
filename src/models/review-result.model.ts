export type Verdict = 'Approved' | 'Needs Improvement' | 'Rejected' | 'Info';

export type Severity = 'Critical' | 'Major' | 'Minor' | 'Suggestion';

export interface CodeIssue {
  severity: Severity;
  description: string;
  lineNumber: number;
  originalCode?: string;
  suggestedCode: string;
}

export interface GroundingSource {
  title: string;
  uri: string;
}

export interface ReviewResult {
  overallVerdict: Verdict;
  summary: string;
  issues: CodeIssue[];
  sources?: GroundingSource[];
}

export type ReviewType = 'QuickScan' | 'Standard' | 'DeepDive' | 'BestPractices';