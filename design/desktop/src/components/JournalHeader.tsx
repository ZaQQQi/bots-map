import type { ReactNode } from 'react';
import { UpdatedAt } from './UpdatedAt';

/** Шапка разделов «Отчёты» и «Замечания» */
export function JournalHeader({
  title,
  desc,
  children,
}: {
  title: string;
  desc: string;
  children?: ReactNode;
}) {
  return (
    <header className="section-header">
      <div className="section-header__top">
        <h2>{title}</h2>
        <UpdatedAt />
      </div>
      <p className="desc">{desc}</p>
      {children}
    </header>
  );
}
