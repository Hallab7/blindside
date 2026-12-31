'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  CircleUserRound,
  Clapperboard,
  Film,
  Library,
  Menu,
  NotebookPen,
  Play,
  Send,
  Target,
  Users,
  X,
} from 'lucide-react';

const publicLinks = [
  ['/how-it-works', 'How it works'],
  ['/coaches', 'For coaches'],
];
const groups = [
  {
    title: 'Notebook',
    items: [
      ['/notebook', 'My sessions', BookOpen],
      ['/notebook/library', 'Film library', Library],
      ['/notebook/studio', 'Decision studio', Clapperboard],
      ['/notebook/practice', 'Field practice', Target],
      ['/notebook/preparation', 'Preparation', NotebookPen],
      ['/notebook/schedule', 'Schedule and inbox', CalendarDays],
    ],
  },
  {
    title: 'Team',
    items: [
      ['/notebook/teams', 'Teams and invitations', Users],
      ['/notebook/contributions', 'My camera contributions', Send],
    ],
  },
  { title: 'Account', items: [['/notebook/account', 'Account and storage', CircleUserRound]] },
];

function Brand() {
  return (
    <Link className="brand" href="/" aria-label="Blindside home">
      <img src="/brand/blindside-pitch.png" width="150" height="30" alt="Blindside" />
    </Link>
  );
}

function Drawer({ label, children }) {
  const ref = useRef(null);
  return (
    <>
      <button
        type="button"
        className="icon-btn mobile-menu"
        aria-label={'Open ' + label}
        aria-haspopup="dialog"
        onClick={() => ref.current.showModal()}
      >
        <Menu />
      </button>
      <dialog
        ref={ref}
        className="drawer"
        aria-label={label}
        onClick={(e) => {
          if (e.target === ref.current) ref.current.close();
        }}
      >
        <div
          className="drawer-content"
          onClick={(e) => {
            if (e.target.closest('a')) ref.current.close();
          }}
        >
          <div className="row">
            <Brand />
            <button
              type="button"
              className="icon-btn"
              aria-label={'Close ' + label}
              onClick={() => ref.current.close()}
            >
              <X />
            </button>
          </div>
          {children}
        </div>
      </dialog>
    </>
  );
}

function PublicBar({ path }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const update = () => setScrolled(window.scrollY > 24);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  const links = publicLinks.map(([href, label]) => (
    <Link key={href} href={href} aria-current={path === href ? 'page' : undefined}>
      {label}
    </Link>
  ));
  return (
    <header className={'mast' + (scrolled ? ' scrolled' : '')}>
      <div className="mast-inner shell">
        <Brand />
        <nav className="desktop-nav" aria-label="Main">
          {links}
        </nav>
        <div className="mast-actions">
          <Link href="/demo" className="watch-demo" aria-current={path === '/demo' ? 'page' : undefined}>
            <Play size={16} fill="currentColor" aria-hidden="true" /> Watch demo
          </Link>
          <Link className="nav-cta" href="/notebook">
            My sessions <ArrowRight size={16} />
          </Link>
          <Drawer key={path} label="main menu">
            <nav aria-label="Main">
              {links}
              <Link href="/notebook">
                My sessions <ArrowRight size={16} />
              </Link>
            </nav>
          </Drawer>
        </div>
      </div>
    </header>
  );
}

function Footer() {
  return (
    <footer className="footer">
      <div className="shell">
        <div className="footer-top">
          <div>
            <Brand />
            <p>A private football notebook for the decisions you take back to the pitch.</p>
          </div>
          <nav aria-label="Training links">
            <strong>Training</strong>
            {publicLinks.map(([href, label]) => (
              <Link key={href} href={href}>
                {label}
              </Link>
            ))}
          </nav>
          <nav aria-label="About Blindside">
            <strong>Resources</strong>
            {[
              ['/support', 'Support'],
              ['/accessibility', 'Accessibility'],
              ['/privacy', 'Privacy'],
              ['/terms', 'Terms'],
            ].map(([href, label]) => (
              <Link key={href} href={href}>
                {label}
              </Link>
            ))}
          </nav>
        </div>
      </div>
    </footer>
  );
}

function NotebookLinks({ path, sections, label, className }) {
  return (
    <nav aria-label={label} className={className}>
      {sections.map(({ title, items }) => (
        <div className="nav-group" key={title}>
          {items.map(([href, name, Icon]) => {
            const active = path === href ||
              (href === '/notebook' ? path.startsWith('/notebook/sessions/') : path.startsWith(href + '/'));
            return (
              <Link key={href} href={href} aria-current={active ? 'page' : undefined}>
                <Icon size={17} aria-hidden="true" />
                {name}
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

function NotebookFrame({ path, children }) {
  return (
    <div className="notebook-frame dark">
      <header className="notebook-header">
        <div className="shell notebook-masthead">
          <Brand />
          <Link href="/notebook" className="notebook-home">Notebook</Link>
          <NotebookLinks path={path} sections={groups.slice(1)} label="Team and account" className="notebook-tools" />
          <Drawer key={path} label="notebook navigation">
            <NotebookLinks path={path} sections={groups} label="Notebook" />
          </Drawer>
        </div>
        <div className="notebook-sections">
          <NotebookLinks path={path} sections={groups.slice(0, 1)} label="Notebook" className="shell" />
        </div>
      </header>
      {children}
    </div>
  );
}

export default function SiteFrame({ children }) {
  const path = usePathname() ?? '/';
  if (path === '/notebook' || path.startsWith('/notebook/'))
    return <NotebookFrame path={path}>{children}</NotebookFrame>;
  const utility = ['/login', '/join', '/trial'].includes(path);
  const marketing = [
    '/',
    ...publicLinks.map(([href]) => href),
    '/accessibility',
    '/support',
    '/privacy',
    '/terms',
  ].includes(path);
  return (
    <div className={utility ? 'public-frame dark utility' : 'public-frame'}>
      {utility ? (
        <header className="utility-bar">
          <div className="shell">
            <Brand />
            <Link href="/">
              <span aria-hidden="true">←</span> Back to home
            </Link>
          </div>
        </header>
      ) : (
        <PublicBar path={path} />
      )}
      {children}
      {marketing && (
        <>
          {path === '/' && (
            <section className="closing" aria-label="Open your notebook">
              <Film size={28} />
              <h2>Bring your next match.</h2>
              <p>Choose a moment from your footage and make it your next session.</p>
              <Link href="/notebook" className="primary">
                Open my notebook <ArrowRight size={18} />
              </Link>
            </section>
          )}
          <Footer />
        </>
      )}
    </div>
  );
}
