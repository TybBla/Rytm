import { useId, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

interface ChartTableProps {
  /** Prefiks identyfikatora tabeli (przycisk ma `aria-controls`). */
  id: string;
  caption: string;
  columns: [string, string];
  rows: { label: string; value: ReactNode }[];
}

/** Tabela z danymi wykresu: zawsze w DOM (`sr-only`), przycisk pokazuje ją wszystkim (Ruling 15). */
export function ChartTable({ id, caption, columns, rows }: ChartTableProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const tableId = `${id}-${useId()}`;
  return (
    <div>
      <button
        type="button"
        className="text-field-deep min-h-11 rounded-button px-1 text-[13px] font-medium underline"
        aria-expanded={open}
        aria-controls={tableId}
        onClick={() => {
          setOpen((v) => !v);
        }}
      >
        {open ? t('stats.chart.hideTable') : t('stats.chart.showTable')}
      </button>
      <table id={tableId} className={open ? 'text-ink w-full text-left' : 'sr-only'}>
        <caption className="text-muted pb-1 text-left text-[13px]">{caption}</caption>
        <thead>
          <tr>
            <th scope="col" className="py-1 pr-3 text-[13px] font-medium">
              {columns[0]}
            </th>
            <th scope="col" className="py-1 text-[13px] font-medium">
              {columns[1]}
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              <th scope="row" className="py-1 pr-3 text-[13px] font-normal">
                {r.label}
              </th>
              <td className="py-1 text-[13px] tabular-nums">{r.value}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
