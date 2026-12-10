import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

// Mirrors backend/src/modules/zaps/zap.model.ts (ZapDto) and zap.schema.ts (ZapInput)
export interface ZapStepTrigger {
  app: string;
  event: string;
  config: Record<string, string>;
}

export interface ZapStepAction {
  app: string;
  type: string;
  config: Record<string, string>;
}

export interface ZapInput {
  name: string;
  enabled: boolean;
  trigger: ZapStepTrigger;
  action: ZapStepAction;
}

export interface Zap extends ZapInput {
  id: string;
  createdAt: string;
  updatedAt: string;
}

export interface ZapRun {
  id: string;
  status: 'running' | 'success' | 'error';
  error: string | null;
  trigger: { repo?: string; number?: number; title?: string; url?: string };
  resultUrl: string | null;
  createdAt: string;
}

@Injectable({ providedIn: 'root' })
export class ZapsService {
  private readonly http = inject(HttpClient);

  list() {
    return this.http.get<Zap[]>('/api/zaps');
  }

  get(id: string) {
    return this.http.get<Zap>(`/api/zaps/${id}`);
  }

  create(input: ZapInput) {
    return this.http.post<Zap>('/api/zaps', input);
  }

  update(id: string, input: ZapInput) {
    return this.http.put<Zap>(`/api/zaps/${id}`, input);
  }

  setEnabled(id: string, enabled: boolean) {
    return this.http.patch<Zap>(`/api/zaps/${id}`, { enabled });
  }

  runs(id: string) {
    return this.http.get<ZapRun[]>(`/api/zaps/${id}/runs`);
  }

  delete(id: string) {
    return this.http.delete<void>(`/api/zaps/${id}`);
  }
}
