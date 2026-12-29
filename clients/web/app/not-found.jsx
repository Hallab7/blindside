import Link from 'next/link';

export default function NotFound() {
  return (
    <main id="main" className="missing">
      <h1>404</h1>
      <p>We couldn’t find that page.</p>
      <Link href="/" className="primary">
        Return to Blindside
      </Link>
    </main>
  );
}
