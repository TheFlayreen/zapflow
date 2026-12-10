import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { AppDef } from '../../core/api/apps.service';
import { ZapEditor } from './zap-editor';

const catalog: AppDef[] = [
  {
    id: 'github',
    name: 'GitHub',
    description: '',
    color: '#000',
    available: true,
    triggers: [
      {
        id: 'pull_request.opened',
        name: 'Pull request opened',
        description: '',
        configFields: [{ key: 'repo', label: 'Repository', type: 'repo', required: true }],
        sampleFields: [{ path: 'pull_request.user.login', label: 'PR author', example: 'octocat' }],
      },
    ],
    actions: [
      {
        id: 'pull_request.comment',
        name: 'Comment on pull request',
        description: '',
        configFields: [{ key: 'body', label: 'Comment', type: 'textarea', required: true, supportsTemplate: true }],
      },
      {
        id: 'pull_request.request_reviewers',
        name: 'Request reviewers',
        description: '',
        configFields: [{ key: 'reviewers', label: 'Reviewers', type: 'users', required: true }],
      },
    ],
  },
  { id: 'jira', name: 'Jira', description: '', color: '#00f', available: false, triggers: [], actions: [] },
];

describe('ZapEditor', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [ZapEditor],
      providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([])],
    });
    http = TestBed.inject(HttpTestingController);
  });

  function create() {
    const fixture = TestBed.createComponent(ZapEditor);
    fixture.detectChanges();
    http.expectOne('/api/apps').flush(catalog);
    http.expectOne('/api/github/repos').flush([{ fullName: 'octo/repo', private: false, htmlUrl: '' }]);
    fixture.detectChanges();
    return fixture;
  }

  it('shows coming-soon apps as disabled tiles', () => {
    const el = create().nativeElement as HTMLElement;
    const jira = [...el.querySelectorAll<HTMLButtonElement>('.app-tile')].find((b) => b.textContent?.includes('Jira'));
    expect(jira?.disabled).toBe(true);
    expect(jira?.textContent).toContain('Soon');
  });

  it('selecting GitHub picks its only trigger and builds the config fields', () => {
    const fixture = create();
    const editor = fixture.componentInstance as unknown as {
      selectTriggerApp(id: string): void;
      selectActionApp(id: string, type?: string): void;
      form: ZapEditor['form'];
      preview(t: string): string;
    };
    editor.selectTriggerApp('github');
    editor.selectActionApp('github', 'pull_request.comment');
    const value = editor.form.getRawValue();
    expect(value.trigger).toEqual({ app: 'github', event: 'pull_request.opened', config: { repo: '' } });
    expect(value.action).toEqual({ app: 'github', type: 'pull_request.comment', config: { body: '' } });
    expect(editor.preview('Thanks @{{pull_request.user.login}}!')).toBe('Thanks @octocat!');
  });

  function reviewersEditor() {
    const fixture = create();
    const editor = fixture.componentInstance as unknown as {
      selectTriggerApp(id: string): void;
      selectActionApp(id: string, type?: string): void;
      form: ZapEditor['form'];
    };
    editor.selectTriggerApp('github');
    editor.selectActionApp('github', 'pull_request.request_reviewers');
    editor.form.controls.trigger.controls.config.controls['repo']!.setValue('octo/repo');
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const reviewers = editor.form.controls.action.controls.config.controls['reviewers']!;
    return { fixture, el, reviewers };
  }

  it('picks reviewers from the repo collaborators only, with no free-text field', () => {
    const { fixture, el, reviewers } = reviewersEditor();
    http.expectOne('/api/github/repos/octo/repo/collaborators').flush([
      { login: 'anna', avatarUrl: '' },
      { login: 'Petro', avatarUrl: '' },
    ]);
    fixture.detectChanges();
    expect(el.querySelector('#action-reviewers')).toBeNull();

    const person = (login: string) => [...el.querySelectorAll<HTMLButtonElement>('.person')].find((b) => b.textContent?.includes(login))!;
    person('anna').click();
    person('Petro').click();
    expect(reviewers.value).toBe('anna, Petro');
    person('anna').click();
    expect(reviewers.value).toBe('Petro');
    fixture.detectChanges();
    expect(person('Petro').getAttribute('aria-pressed')).toBe('true');
    expect(person('anna').getAttribute('aria-pressed')).toBe('false');

    reviewers.setValue('Petro, stranger'); // e.g. a Copilot draft
    fixture.detectChanges();
    person('stranger').click();
    expect(reviewers.value).toBe('Petro');
  });

  it('says so when the user is the only person on the repo', () => {
    const { fixture, el } = reviewersEditor();
    http.expectOne('/api/github/repos/octo/repo/collaborators').flush([]);
    fixture.detectChanges();
    expect(el.querySelector('.notice')?.textContent).toContain("You're the only person with access to octo/repo");
    expect(el.querySelector('.notice a')?.getAttribute('href')).toBe('https://github.com/octo/repo/settings/access');
  });
});
