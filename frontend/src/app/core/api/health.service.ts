import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

export interface HealthStatus {
  status: 'ok';
  db: 'up' | 'down';
}

@Injectable({ providedIn: 'root' })
export class HealthService {
  private readonly http = inject(HttpClient);

  check() {
    return this.http.get<HealthStatus>('/api/health');
  }
}
