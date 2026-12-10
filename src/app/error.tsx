"use client";

export default function ErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="sec">
      <div className="wrap content stack">
        <span className="label">Application error</span>
        <h2 className="title">
          Something went <em>wrong.</em>
        </h2>
        <p className="lead">{error.message || "An unexpected error occurred."}</p>
        <div>
          <button type="button" className="btn" onClick={reset}>
            Try again
          </button>
        </div>
      </div>
    </main>
  );
}

