import type { ReactNode, CSSProperties } from 'react';

export function Panel({ title, sub, children, tone, className = '', style }: { title?: string; sub?: string; children: ReactNode; tone?: 'light' | 'red' | 'blue' | 'green'; className?: string; style?: CSSProperties }) {
  return (
    <section className={`px ${tone ?? ''} ${className}`} style={style}>
      {title && (
        <h3>
          <span>{title}</span>
          {sub && <span className="sub">{sub}</span>}
        </h3>
      )}
      {children}
    </section>
  );
}
