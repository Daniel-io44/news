import { createRef } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ArticleSearchControls } from './ArticleSearchControls';

describe('ArticleSearchControls', () => {
  it('submits the current query and updates category filters', () => {
    const onSubmitQuery = vi.fn();
    const onToggleCategory = vi.fn();
    const onDateChange = vi.fn();
    const onClearDate = vi.fn();
    render(
      <ArticleSearchControls
        query="AI"
        searchInput={createRef<HTMLInputElement>()}
        onQueryChange={vi.fn()}
        onSubmitQuery={onSubmitQuery}
        selectedCategories={[]}
        onToggleCategory={onToggleCategory}
        onSelectAll={vi.fn()}
        selectedDate="2026-10-31"
        onDateChange={onDateChange}
        onClearDate={onClearDate}
      />,
    );

    const dateButton = screen.getByRole('button', { name: /Choose date/ });
    const allDatesButton = screen.getByRole('button', { name: 'All' });
    expect(dateButton.textContent).toContain('Oct 31, 2026');
    expect(dateButton.querySelector('.date-picker-date-compact')?.textContent).toBe('10/31/26');
    expect(allDatesButton.textContent).toBe('All');
    expect(dateButton.closest('.date-filters')).toBe(allDatesButton.closest('.date-filters'));
    expect(dateButton.closest('.date-filters')?.querySelectorAll('button')).toHaveLength(2);

    fireEvent.keyDown(screen.getByRole('searchbox'), { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Finance' }));
    fireEvent.click(dateButton);
    expect(Boolean(screen.getByRole('dialog', { name: 'Choose publication date' }))).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Previous month' }));
    expect(screen.getByRole('dialog').textContent).toContain('September 2026');
    fireEvent.click(screen.getByRole('button', { name: 'Next month' }));
    fireEvent.click(screen.getByRole('button', { name: 'Friday, October 30, 2026' }));
    fireEvent.click(allDatesButton);

    expect(onSubmitQuery).toHaveBeenCalledOnce();
    expect(onToggleCategory).toHaveBeenCalledWith('Finance');
    expect(onDateChange).toHaveBeenCalledWith('2026-10-30');
    expect(onClearDate).toHaveBeenCalledOnce();
  });
});
