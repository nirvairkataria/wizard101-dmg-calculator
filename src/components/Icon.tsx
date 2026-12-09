import { useEffect, useState } from 'react';
import { GLYPH, iconUrls, type IconKey } from '../data/icons';

/** Shows a Wizard101 icon, falling back through local file -> wiki -> glyph. */
export function Icon({ name, size = 20, color, title }: { name: IconKey; size?: number; color?: string; title?: string }) {
  const urls = iconUrls(name);
  const [idx, setIdx] = useState(0);
  const [loaded, setLoaded] = useState(false);
  // If a remote image hangs (blocked host, slow proxy), fall back instead of showing a blank.
  useEffect(() => {
    if (loaded || idx >= urls.length) return;
    const t = setTimeout(() => setIdx((i) => i + 1), 5000);
    return () => clearTimeout(t);
  }, [idx, loaded, urls.length]);
  if (idx < urls.length) {
    return (
      <img
        className="icon"
        src={urls[idx]}
        width={size}
        height={size}
        alt={title ?? name}
        title={title}
        referrerPolicy="no-referrer"
        loading="lazy"
        onLoad={() => setLoaded(true)}
        onError={() => setIdx((i) => i + 1)}
      />
    );
  }
  return (
    <span className="icon glyph" title={title ?? name} style={{ width: size, height: size, fontSize: size * 0.7, color, borderColor: color }}>
      {GLYPH[name]}
    </span>
  );
}
