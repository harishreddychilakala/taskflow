export function LoadingState({ message = 'Loading...' }) {
  return (
    <div className="state-box" role="status" aria-live="polite">
      <div className="spinner" aria-hidden="true" />
      <p className="state-desc">{message}</p>
    </div>
  );
}
