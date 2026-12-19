import Link from 'next/link';
export default function NotFound() {
  return (
    <div className="empty-page page-width">
      <span className="eyebrow">SIGNAL LOST / 404</span>
      <h1>This route is off the map.</h1>
      <p>Head back to base and find your next loadout.</p>
      <Link className="button button-primary" href="/">
        Return home
      </Link>
    </div>
  );
}
