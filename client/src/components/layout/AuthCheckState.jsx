import { Button } from '../ui/Button.jsx';
import { Skeleton } from '../ui/Skeleton.jsx';

export function AuthCheckState({ isLoading, isError, onRetry, loadingLabel }) {
  if (isLoading) {
    return (
      <div className="space-y-4 py-8" role="status" aria-busy="true" aria-label={loadingLabel}>
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (isError) {
    return (
      <section
        role="alert"
        className="rounded-[var(--radius-lg)] border border-danger/30 bg-danger-soft p-6 text-ink"
      >
        <h1 className="text-xl text-danger">Unable to verify your session</h1>
        <p className="mt-1 text-sm text-ink-muted">
          The server could not be reached. Please check your connection and try again.
        </p>
        <Button type="button" variant="primary" size="sm" className="mt-4" onClick={onRetry}>
          Retry
        </Button>
      </section>
    );
  }

  return null;
}
