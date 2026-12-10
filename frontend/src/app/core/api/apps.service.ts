import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { shareReplay } from 'rxjs';

// Mirrors backend/src/modules/apps/catalog.ts
export type ConfigFieldType = 'repo' | 'text' | 'textarea' | 'users';

export interface ConfigField {
  key: string;
  label: string;
  type: ConfigFieldType;
  required: boolean;
  placeholder?: string;
  help?: string;
  supportsTemplate?: boolean;
  maxLength?: number;
  list?: { item: string; pattern: string; maxItems: number };
}

export interface SampleField {
  path: string;
  label: string;
  example: string;
}

export interface TriggerDef {
  id: string;
  name: string;
  description: string;
  configFields: ConfigField[];
  sampleFields: SampleField[];
}

export interface ActionDef {
  id: string;
  name: string;
  description: string;
  configFields: ConfigField[];
  requiresTrigger?: string[];
}

export interface AppDef {
  id: string;
  name: string;
  description: string;
  color: string;
  available: boolean;
  triggers: TriggerDef[];
  actions: ActionDef[];
}

@Injectable({ providedIn: 'root' })
export class AppsService {
  private readonly http = inject(HttpClient);

  /** The catalog is static per deploy: fetch once, share. */
  readonly apps$ = this.http.get<AppDef[]>('/api/apps').pipe(shareReplay(1));
}
