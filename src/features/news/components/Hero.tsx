import { ARTICLE_CATEGORIES } from '../../articles/types';
import { Icon, type IconName } from '../../../shared/ui/Icon';

function topicName(category: (typeof ARTICLE_CATEGORIES)[number]): string {
  return category === 'AI' ? 'Artificial intelligence' : category;
}

function topicSymbol(category: (typeof ARTICLE_CATEGORIES)[number]): IconName {
  return category === 'AI' ? 'ai' : category === 'Finance' ? 'chart' : 'cpu';
}

export function Hero() {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-copy">
        <p className="eyebrow">
          <Icon name="sparkle" /> FRESH PERSPECTIVES, ALL IN ONE PLACE
        </p>
        <h1 id="hero-title">
          A clearer view.
          <br />
          <span>Of what’s next.</span>
        </h1>
        <p className="hero-description">
          News and perspectives about AI, finance, and technology, gathered in one thoughtful
          reading space.
        </p>
        <div className="hero-actions">
          <a className="pill-button primary-button" href="#articles-section">
            <span className="primary-button-label">Explore the articles</span>
            <span className="button-icon">
              <Icon name="arrow-up-right" />
            </span>
          </a>
          <span className="hero-caption">
            Updated hourly.
            <br />
            <span>Sources: Yahoo Finance and X.</span>
          </span>
        </div>
      </div>
      <div className="hero-art" aria-hidden="true">
        <div className="orbit orbit-one" />
        <div className="orbit orbit-two" />
        <div className="perspective-card">
          <div className="perspective-top">
            <span className="mini-mark">XO</span>
            <span>THE XO NEWS COLLECTION</span>
            <span className="tiny-dot" />
          </div>
          <p className="perspective-title">
            Three perspectives.
            <br />
            <span>One bigger picture.</span>
          </p>
          {ARTICLE_CATEGORIES.map((category) => (
            <div className="topic-row" key={category}>
              <span className={`topic-icon topic-${category.toLowerCase()}`}>
                <Icon name={topicSymbol(category)} />
              </span>
              <div>
                <strong>{topicName(category)}</strong>
                <span>Stories, ideas, and developments</span>
              </div>
              <span className="topic-arrow">
                <Icon name="arrow-up-right" />
              </span>
            </div>
          ))}
          <div className="perspective-bottom">
            <span>Independent perspectives</span>
            <span>LIVE FEED</span>
          </div>
        </div>
        <div className="floating-icon icon-spark">
          <Icon name="sparkle" />
        </div>
        <div className="floating-icon icon-arrow">
          <Icon name="arrow-up-right" />
        </div>
        <div className="floating-note">
          <Icon name="sparkle" />
          <div>
            <strong>Less noise. More perspective.</strong>
            <span>Updated every hour</span>
          </div>
        </div>
      </div>
    </section>
  );
}
