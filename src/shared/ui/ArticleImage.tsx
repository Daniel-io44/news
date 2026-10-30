import { useState } from 'react';
import type { Article } from '../../features/articles/types';

const FALLBACK_IMAGE = '/assets/articles/fallback-editorial.svg';

interface ArticleImageProps {
  article: Article;
  className?: string;
}

export function ArticleImage({ article, className }: ArticleImageProps) {
  const [source, setSource] = useState(article.imageUrl || FALLBACK_IMAGE);

  return (
    <img
      className={className}
      src={source}
      alt={article.imageAlt || `Illustration for ${article.title}`}
      width="800"
      height="450"
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onError={() => {
        if (source !== FALLBACK_IMAGE) setSource(FALLBACK_IMAGE);
      }}
    />
  );
}
