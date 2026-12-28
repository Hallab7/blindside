import Link from 'next/link';
import './style.css';

export const metadata = {
  title: 'Blindside — Football decision training',
  description: 'Train football decisions with your own match footage.',
};

export default function Layout({ children }) {
  return (
    <html lang="en">
      <body>
        <a className="skip" href="#main">
          Skip to content
        </a>
        <header className="mast">
          <div className="mast-inner">
            <Link href="/" className="brand">
              <span className="brand-mark" aria-hidden="true" />
              Blindside
            </Link>
            <nav aria-label="Main">
              <Link href="/#method">How it works</Link>
              <Link href="/app">My sessions</Link>
            </nav>
          </div>
        </header>
        {children}
      </body>
    </html>
  );
}
