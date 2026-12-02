import { CalendarCheck } from 'lucide-react';
import { data } from '../lib/data';
import { formatDateRu } from '../lib/dates';

/** «Обновлено: 4 декабря 2026» — в шапке каждого раздела */
export function UpdatedAt() {
  return (
    <span
      className="updated-at"
      title="Дата последнего обновления данных по ботам и рутинам"
    >
      <CalendarCheck size={14} />
      Обновлено: {formatDateRu(data.meta.updatedAt)}
    </span>
  );
}
