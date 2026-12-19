import { Link } from 'react-router';

export interface EmptyStateProps {
  title: string;
  body: string;
  action?: { label: string; to: string };
}

export function EmptyState({ title, body, action }: EmptyStateProps) {
  return (
    <section className="mx-auto flex max-w-prose flex-col items-start gap-3 py-8">
      <h1 className="font-display text-h1 text-ink">{title}</h1>
      <p className="text-muted">{body}</p>
      {action !== undefined && (
        <Link
          to={action.to}
          className="bg-field text-on-field rounded-button inline-flex min-h-11 items-center px-5 font-medium"
        >
          {action.label}
        </Link>
      )}
    </section>
  );
}
