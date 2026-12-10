import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import type { ApiIssue } from './api-error';
import type { ZapInput } from './zaps.service';

// Mirrors backend/src/modules/copilot/copilot.service.ts (CopilotDraft)
export interface CopilotDraft {
  draft: ZapInput & { enabled: false };
  explanation: string;
  issues: ApiIssue[];
}

@Injectable({ providedIn: 'root' })
export class CopilotService {
  private readonly http = inject(HttpClient);

  draft(prompt: string) {
    return this.http.post<CopilotDraft>('/api/copilot/draft', { prompt });
  }
}
