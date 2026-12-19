import { Link } from 'react-router';

export interface EmptyStateProps {
  title: string;
  body: string;
  /** Jeden przycisk: link (`to`) albo przycisk wywołujący `onClick`. */
  action?: { label: string; to: string } | { label: string; onClick: () => void };
  /** Poziom nagłówka; `2`, gdy ekran ma już własny `h1`. */
  headingLevel?: 1 | 2;
}

const BUTTON =
  'bg-field text-on-field rounded-button inline-flex min-h-11 items-center px-5 font-medium';

export function EmptyState({ title, body, action, headingLevel = 1 }: EmptyStateProps) {
  const Heading = headingLevel === 1 ? 'h1' : 'h2';
  return (
    <section className="mx-auto flex max-w-prose flex-col items-start gap-3 py-8">
      <Heading className="font-display text-h1 text-ink">{title}</Heading>
      <p className="text-muted">{body}</p>
      {action !== undefined &&
        ('to' in action ? (
          <Link to={action.to} className={BUTTON}>
            {action.label}
          </Link>
        ) : (
          <button type="button" onClick={action.onClick} className={BUTTON}>
            {action.label}
          </button>
        ))}
    </section>
  );
}
