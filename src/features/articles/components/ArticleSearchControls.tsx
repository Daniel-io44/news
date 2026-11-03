import type { RefObject } from 'react';
import { ARTICLE_CATEGORIES, type ArticleCategory } from '../types';
import { Icon } from '../../../shared/ui/Icon';
import { DatePicker } from './DatePicker';

interface ArticleSearchControlsProps {
  query: string;
  searchInput: RefObject<HTMLInputElement>;
  onQueryChange: (query: string) => void;
  onSubmitQuery: () => void;
  selectedCategories: ArticleCategory[];
  onToggleCategory: (category: ArticleCategory) => void;
  onSelectAll: () => void;
  selectedDate: string;
  onDateChange: (date: string) => void;
  onClearDate: () => void;
  onSearchBlur?: () => void;
  inHeader?: boolean;
}

export function ArticleSearchControls({
  query,
  searchInput,
  onQueryChange,
  onSubmitQuery,
  selectedCategories,
  onToggleCategory,
  onSelectAll,
  selectedDate,
  onDateChange,
  onClearDate,
  onSearchBlur,
  inHeader = false,
}: ArticleSearchControlsProps) {
  return (
    <div
      className={inHeader ? 'reader-controls header-reader-controls' : 'reader-controls'}
      role="search"
      aria-label="Find articles"
    >
      <label className="search">
        <Icon name="search" />
        <input
          ref={searchInput}
          type="search"
          value={query}
          onBlur={onSearchBlur}
          onChange={(event) => onQueryChange(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') onSubmitQuery();
          }}
          placeholder="Search articles, topics, publishers…"
          aria-label="Search articles, topics, and publishers"
        />
        {!inHeader && <kbd>/</kbd>}
      </label>
      <div className="reader-filter-row">
        <div className="date-filters" role="group" aria-label="Filter by date">
          <DatePicker selectedDate={selectedDate} onDateChange={onDateChange} />
          <button
            type="button"
            className={`pill-button pill-button--quiet pill-button--small all-dates ${selectedDate === '' ? 'active' : ''}`}
            aria-pressed={selectedDate === ''}
            onClick={onClearDate}
            aria-label="All"
          >
            <span>All</span>
          </button>
        </div>
        <div className="filters" role="group" aria-label="Filter by category">
          <button
            type="button"
            className={`pill-button pill-button--quiet pill-button--small ${selectedCategories.length === 0 ? 'active' : ''}`}
            aria-pressed={selectedCategories.length === 0}
            onClick={onSelectAll}
          >
            <span className="filter-icon">
              <Icon name="all" />
            </span>
            <span>All topics</span>
          </button>
          {ARTICLE_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              className={`pill-button pill-button--quiet pill-button--small filter-${category.toLowerCase()} ${selectedCategories.includes(category) ? 'active' : ''}`}
              aria-pressed={selectedCategories.includes(category)}
              onClick={() => onToggleCategory(category)}
            >
              <span className="filter-icon">
                <Icon name={category === 'AI' ? 'ai' : category === 'Finance' ? 'chart' : 'cpu'} />
              </span>
              <span>{category}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
