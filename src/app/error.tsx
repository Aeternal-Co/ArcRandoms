'use client';
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <div className="empty-page page-width">
      <span className="eyebrow">SIGNAL INTERRUPTED</span>
      <h1>Something went wrong.</h1>
      <p>Your saved account data is kept on the server. Try loading this page again.</p>
      <button className="button button-primary" onClick={reset}>
        Try again
      </button>
    </div>
  );
}
