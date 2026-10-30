import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ArticleSearchControls } from './ArticleSearchControls';

describe('ArticleSearchControls', () => {
  it('submits the current query and updates category filters', () => {
    const onSubmitQuery = vi.fn();
    const onToggleCategory = vi.fn();
    render(
      <ArticleSearchControls
        query="AI"
        searchInput={createRef<HTMLInputElement>()}
        onQueryChange={vi.fn()}
        onSubmitQuery={onSubmitQuery}
        selectedCategories={[]}
        onToggleCategory={onToggleCategory}
        onSelectAll={vi.fn()}
      />,
    );

    fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Finance' }));

    expect(onSubmitQuery).toHaveBeenCalledOnce();
    expect(onToggleCategory).toHaveBeenCalledWith('Finance');
  });
});
