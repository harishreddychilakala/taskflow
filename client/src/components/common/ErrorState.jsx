import { AlertTriangle } from 'lucide-react';

export function ErrorState({ title = 'Unable to load data', message, onRetry }) {
  return (
    <div className="state-box" role="alert">
      <AlertTriangle size={24} color="#dc2626" aria-hidden="true" />
      <h3 className="state-title">{title}</h3>
      {message && <p className="state-desc">{message}</p>}
      {onRetry && (
        <button type="button" className="btn btn-secondary btn-sm" onClick={onRetry}>
          Try Again
        </button>
      )}
    </div>
  );
}
