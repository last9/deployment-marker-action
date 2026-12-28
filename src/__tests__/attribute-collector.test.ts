/**
 * Tests for attribute collector
 */

import { collectAttributes, normalizeSummary } from '../attribute-collector';
import type { ContextProvider } from '../core/types/provider';

function makeContext(commitMessage: string): ContextProvider {
  return {
    getRepository: () => ({ owner: 'last9', name: 'api', fullName: 'last9/api' }),
    getWorkflow: () => ({
      name: 'Deploy',
      runId: 123,
      runNumber: 45,
      runAttempt: 1
    }),
    getCommit: () => ({
      sha: 'abc123',
      ref: 'refs/heads/main',
      message: commitMessage
    }),
    getActor: () => ({ username: 'octocat' }),
    getEvent: () => ({ name: 'push' })
  } as unknown as ContextProvider;
}

describe('normalizeSummary', () => {
  it('collapses multiline text with "; "', () => {
    expect(normalizeSummary('feat: add retry\r\n\r\n  handles 429s  \rwith jitter')).toBe(
      'feat: add retry; handles 429s; with jitter'
    );
  });

  it('truncates strings longer than 512 codepoints with ellipsis', () => {
    const input = 'é'.repeat(520);
    const result = normalizeSummary(input);
    expect(Array.from(result).length).toBe(512);
    expect(result.endsWith('…')).toBe(true);
  });

  it.each([511, 512])('keeps %i codepoints untouched', length => {
    const input = 'é'.repeat(length);
    expect(normalizeSummary(input)).toBe(input);
  });

  it('truncates 513 codepoints to 511 plus ellipsis', () => {
    expect(normalizeSummary('é'.repeat(513))).toBe(`${'é'.repeat(511)}…`);
  });

  it('counts astral characters as one codepoint without splitting surrogate pairs', () => {
    expect(normalizeSummary('🚀'.repeat(512))).toBe('🚀'.repeat(512));
    expect(normalizeSummary('🚀'.repeat(513))).toBe(`${'🚀'.repeat(511)}…`);
  });

  it('counts the "; " separators toward the limit', () => {
    const result = normalizeSummary(`${'a'.repeat(300)}\n${'b'.repeat(300)}`);
    expect(result).toBe(`${'a'.repeat(300)}; ${'b'.repeat(209)}…`);
  });

  it('returns empty string for whitespace-only input', () => {
    expect(normalizeSummary('  \n\t\r\n  ')).toBe('');
  });
});

describe('collectAttributes', () => {
  it('populates summary from commit_message while keeping commit_message', () => {
    const attrs = collectAttributes(makeContext('feat: rollout\n\nDetails here'), {
      includeGitHub: true,
      customAttributes: {},
      serviceName: 'api',
      env: 'production'
    });

    expect(attrs['commit_message']).toBe('feat: rollout\n\nDetails here');
    expect(attrs['summary']).toBe('feat: rollout; Details here');
  });

  it('omits summary when commit message is blank', () => {
    const attrs = collectAttributes(makeContext('   \n  '), {
      includeGitHub: true,
      customAttributes: {},
      serviceName: 'api',
      env: 'production'
    });

    expect(attrs['summary']).toBeUndefined();
  });

  it('lets customAttributes.summary override the derived summary', () => {
    const attrs = collectAttributes(makeContext('original message'), {
      includeGitHub: true,
      customAttributes: { summary: 'custom summary' },
      serviceName: 'api',
      env: 'production'
    });

    expect(attrs['summary']).toBe('custom summary');
  });
});
