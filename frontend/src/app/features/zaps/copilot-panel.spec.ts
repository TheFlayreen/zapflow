import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { vi } from 'vitest';
import { CopilotPanel } from './copilot-panel';

describe('CopilotPanel', () => {
  it('sends the prompt and opens the editor with the draft (nothing saved)', async () => {
    TestBed.configureTestingModule({
      imports: [CopilotPanel],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    const http = TestBed.inject(HttpTestingController);
    const router = TestBed.inject(Router);
    const navigate = vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);

    const fixture = TestBed.createComponent(CopilotPanel);
    const panel = fixture.componentInstance as unknown as { prompt: string; submit(): Promise<void> };
    panel.prompt = '  When a pull request is opened, comment thanks ';
    const done = panel.submit();

    const req = http.expectOne('/api/copilot/draft');
    expect(req.request.body).toEqual({ prompt: 'When a pull request is opened, comment thanks' });
    const result = { draft: { name: 'Thanks', enabled: false }, explanation: 'ok', issues: [] };
    req.flush(result);
    await done;

    expect(navigate).toHaveBeenCalledWith('/zaps/new', { state: { copilot: result } });
    http.expectNone('/api/zaps');
    http.verify();
  });
});
