import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

export interface Repo {
  fullName: string;
  private: boolean;
  htmlUrl: string;
}

@Injectable({ providedIn: 'root' })
export class GithubService {
  private readonly http = inject(HttpClient);

  /** Repos the signed-in user administers (a webhook can be added). */
  repos() {
    return this.http.get<Repo[]>('/api/github/repos');
  }
}
