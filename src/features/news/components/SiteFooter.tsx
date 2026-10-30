import type { Theme } from '../../../shared/hooks/useTheme';

interface SiteFooterProps {
  theme: Theme;
}

export function SiteFooter({ theme }: SiteFooterProps) {
  return (
    <footer className="site-footer">
      <a className="brand" href="/" aria-label="XO NEWS home">
        <img
          className="brand-logo"
          src={theme === 'dark' ? '/assets/xo-news-logo-dark.svg' : '/assets/xo-news-logo.svg'}
          alt="XO NEWS"
        />
      </a>
      <span>Independent perspectives. Linked to original sources.</span>
      <span className="footer-note">AI · FINANCE · TECHNOLOGY</span>
    </footer>
  );
}
