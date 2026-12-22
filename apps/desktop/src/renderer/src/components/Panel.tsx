import type { ReactNode, CSSProperties } from 'react';

export function Panel({ title, jp, children, tone, className = '', style }: { title?: string; jp?: string; children: ReactNode; tone?: 'light' | 'red' | 'blue' | 'green'; className?: string; style?: CSSProperties }) {
  return (
    <section className={`px ${tone ?? ''} ${className}`} style={style}>
      {title && (
        <h3>
          <span>{title}</span>
          {jp && <span className="jp">{jp}</span>}
        </h3>
      )}
      {children}
    </section>
  );
}
