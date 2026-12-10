import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';

export interface Repo {
  fullName: string;
  private: boolean;
  htmlUrl: string;
}

export interface Collaborator {
  login: string;
  avatarUrl: string;
}

@Injectable({ providedIn: 'root' })
export class GithubService {
  private readonly http = inject(HttpClient);

  /** Repos the signed-in user administers (a webhook can be added). */
  repos() {
    return this.http.get<Repo[]>('/api/github/repos');
  }

  /** People with access to `owner/name`, for the reviewer picker. */
  collaborators(repo: string) {
    const [owner, name] = repo.split('/').map(encodeURIComponent);
    return this.http.get<Collaborator[]>(`/api/github/repos/${owner}/${name}/collaborators`);
  }
}
