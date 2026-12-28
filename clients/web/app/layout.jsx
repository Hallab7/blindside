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
              <Link href="/how-it-works">How it works</Link>
              <Link href="/app">My sessions</Link>
            </nav>
          </div>
        </header>
        {children}
        <footer className="site-footer shell"><nav aria-label="About Blindside">{[["coaches","Coaches"],["download","Get the app"],["privacy","Privacy"],["terms","Terms"],["accessibility","Accessibility"],["support","Support"]].map(([path,label])=><Link key={path} href={"/"+path}>{label}</Link>)}</nav></footer>
      </body>
    </html>
  );
}
