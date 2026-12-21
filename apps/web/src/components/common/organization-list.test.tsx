import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const state = vi.hoisted(() => ({
  organizations: [] as { id: string; name: string; slug: string; role: string }[],
  error: false,
  pending: false,
}));

vi.mock('@tanstack/react-query', () => ({
  useQuery: () => ({
    data: { items: state.organizations },
    isPending: state.pending,
    isError: state.error,
    refetch: vi.fn(),
  }),
}));

import { OrganizationList } from './organization-list';

describe('OrganizationList', () => {
  beforeEach(() => {
    state.organizations = [];
    state.error = false;
    state.pending = false;
  });

  it('links to real organization workflows and identifies roles', () => {
    state.organizations = [
      { id: 'org-123', name: 'Design studio', slug: 'design-studio', role: 'owner' },
    ];
    const html = renderToStaticMarkup(createElement(OrganizationList));
    expect(html).toContain('/members');
    expect(html).toContain('Design studio');
    expect(html).toContain('owner');
  });

  it('provides onboarding, loading, and retry states', () => {
    expect(renderToStaticMarkup(createElement(OrganizationList))).toContain('Create organization');
    state.pending = true;
    expect(renderToStaticMarkup(createElement(OrganizationList))).toContain(
      'Loading organizations',
    );
    state.pending = false;
    state.error = true;
    expect(renderToStaticMarkup(createElement(OrganizationList))).toContain('Retry');
  });
});
