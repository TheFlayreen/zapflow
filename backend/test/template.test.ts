import { describe, expect, it } from 'vitest';
import { extractPlaceholders, renderTemplate } from '../src/lib/template.js';

const payload = {
  pull_request: { title: 'Fix typo', number: 42, user: { login: 'octocat' } },
  repository: { full_name: 'octo/repo' },
};

describe('renderTemplate', () => {
  it('replaces nested placeholders, tolerating spaces', () => {
    expect(renderTemplate('Thanks @{{pull_request.user.login}} for #{{ pull_request.number }}!', payload)).toBe(
      'Thanks @octocat for #42!',
    );
  });

  it('renders missing values as empty strings', () => {
    expect(renderTemplate('[{{pull_request.body}}]', payload)).toBe('[]');
  });

  it('does not reach into prototypes', () => {
    expect(renderTemplate('{{constructor.name}}|{{__proto__}}|{{pull_request.toString}}', payload)).toBe('||');
  });

  it('leaves text without placeholders untouched', () => {
    expect(renderTemplate('Thanks! {not a placeholder}', payload)).toBe('Thanks! {not a placeholder}');
  });
});

describe('extractPlaceholders', () => {
  it('returns unique paths', () => {
    expect(extractPlaceholders('{{a.b}} {{ a.b }} {{c}}')).toEqual(['a.b', 'c']);
  });
});
