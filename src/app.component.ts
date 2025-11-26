import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { GeminiService } from './services/gemini.service';
import { ReviewResult, ReviewType, Verdict, Severity } from './models/review-result.model';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './app.component.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    .code-textarea {
      height: 400px;
    }
    .result-card {
      border-left-width: 4px;
    }
  `]
})
export class AppComponent {
  private readonly geminiService = inject(GeminiService);

  codeControl = new FormControl('// Paste your code here to start the review...\nfunction helloWorld() {\n  console.log("Hello, developer!");\n}');
  reviewResult = signal<ReviewResult | null>(null);
  isLoading = signal<boolean>(false);
  error = signal<string | null>(null);
  activeReviewType = signal<ReviewType | null>(null);
  copiedCode = signal<string | null>(null);

  async conductReview(reviewType: ReviewType) {
    this.isLoading.set(true);
    this.error.set(null);
    this.reviewResult.set(null);
    this.activeReviewType.set(reviewType);

    try {
      const result = await this.geminiService.performReview(this.codeControl.value || '', reviewType);
      this.reviewResult.set(result);
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'An unexpected error occurred.');
    } finally {
      this.isLoading.set(false);
    }
  }

  copyCode(code: string) {
    navigator.clipboard.writeText(code).then(() => {
      this.copiedCode.set(code);
      setTimeout(() => {
        if (this.copiedCode() === code) {
          this.copiedCode.set(null);
        }
      }, 2000);
    }).catch(err => console.error('Failed to copy code: ', err));
  }

  getVerdictClasses(verdict: Verdict): string {
    const base = 'px-3 py-1 text-sm font-semibold rounded-full inline-block';
    switch (verdict) {
      case 'Approved': return `${base} bg-green-200 text-green-800`;
      case 'Needs Improvement': return `${base} bg-yellow-200 text-yellow-800`;
      case 'Rejected': return `${base} bg-red-200 text-red-800`;
      case 'Info': return `${base} bg-blue-200 text-blue-800`;
      default: return `${base} bg-gray-200 text-gray-800`;
    }
  }

  getSeverityClasses(severity: Severity): string {
    const base = 'px-2.5 py-0.5 text-xs font-medium rounded-full';
    switch (severity) {
      case 'Critical': return `${base} bg-red-600 text-red-100`;
      case 'Major': return `${base} bg-orange-500 text-orange-100`;
      case 'Minor': return `${base} bg-yellow-500 text-yellow-100`;
      case 'Suggestion': return `${base} bg-sky-500 text-sky-100`;
      default: return `${base} bg-gray-500 text-gray-100`;
    }
  }
    
  getSeverityBorder(severity: Severity): string {
    switch (severity) {
      case 'Critical': return 'border-red-500';
      case 'Major': return 'border-orange-500';
      case 'Minor': return 'border-yellow-500';
      case 'Suggestion': return 'border-sky-500';
      default: return 'border-gray-500';
    }
  }

}