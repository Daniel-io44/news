import type { ReactNode } from 'react';
import type { Theme } from '../hooks/useTheme';
import { Icon } from './Icon';

interface SiteHeaderProps {
  theme: Theme;
  onToggleTheme: () => void;
  searchDocked?: boolean;
  searchUndocking?: boolean;
  children?: ReactNode;
}

export function SiteHeader({
  theme,
  onToggleTheme,
  searchDocked = false,
  searchUndocking = false,
  children,
}: SiteHeaderProps) {
  return (
    <header
      className={`site-header ${searchDocked ? 'is-search-docked' : ''} ${searchUndocking ? 'is-search-undocking' : ''}`}
    >
      <a className="brand" href="/" aria-label="XO NEWS home">
        <img
          className="brand-logo"
          src={theme === 'dark' ? '/assets/xo-news-logo-dark.svg' : '/assets/xo-news-logo.svg'}
          alt="XO NEWS"
        />
      </a>
      <div className="header-search-slot" aria-hidden={!searchDocked}>
        {children}
      </div>
      <div className="header-actions">
        <button
          className="theme-toggle"
          type="button"
          onClick={onToggleTheme}
          aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
          title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
        >
          <Icon name={theme === 'dark' ? 'sun' : 'moon'} />
        </button>
      </div>
    </header>
  );
}
