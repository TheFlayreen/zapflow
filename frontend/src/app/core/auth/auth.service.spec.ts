import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from './auth.service';

describe('AuthService', () => {
  let auth: AuthService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    auth = TestBed.inject(AuthService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('loads the signed-in user', async () => {
    const loading = auth.load();
    http.expectOne('/api/auth/me').flush({ id: '1', login: 'octocat', name: null, avatarUrl: null });
    await loading;
    expect(auth.isSignedIn()).toBe(true);
    expect(auth.user()?.login).toBe('octocat');
  });

  it('treats 401 as signed out', async () => {
    const loading = auth.load();
    http.expectOne('/api/auth/me').flush({ error: 'Not signed in' }, { status: 401, statusText: 'Unauthorized' });
    await loading;
    expect(auth.isSignedIn()).toBe(false);
  });
});
