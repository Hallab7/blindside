'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import {
  ArrowRight,
  BookOpen,
  CalendarDays,
  ChevronRight,
  CircleUserRound,
  Clapperboard,
  Film,
  Library,
  Menu,
  NotebookPen,
  PanelLeftClose,
  PanelLeftOpen,
  Send,
  Target,
  Users,
  X,
} from 'lucide-react';

const publicLinks = [
  ['/how-it-works', 'How it works'],
  ['/coaches', 'For coaches'],
  ['/download', 'Get the app'],
];
const groups = [
  {
    title: 'Notebook',
    items: [
      ['/app', 'My sessions', BookOpen],
      ['/app/library', 'Film library', Library],
      ['/app/studio', 'Decision studio', Clapperboard],
      ['/app/practice', 'Field practice', Target],
      ['/app/preparation', 'Preparation', NotebookPen],
      ['/app/schedule', 'Schedule and inbox', CalendarDays],
    ],
  },
  {
    title: 'Team',
    items: [
      ['/app/teams', 'Teams and invitations', Users],
      ['/app/contributions', 'My camera contributions', Send],
    ],
  },
  { title: 'Account', items: [['/app/account', 'Account and storage', CircleUserRound]] },
];

function Brand() {
  return (
    <Link className="brand" href="/" aria-label="Blindside home">
      <span className="brand-mark" aria-hidden="true">
        <i />
        <i />
        <i />
      </span>
      Blindside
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
        <Link className="nav-cta" href="/app">
          My sessions <ArrowRight size={16} />
        </Link>
        <Drawer key={path} label="main menu">
          <nav aria-label="Main">
            {links}
            <Link href="/app">
              My sessions <ArrowRight size={16} />
            </Link>
          </nav>
        </Drawer>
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

function NotebookLinks({ path }) {
  return (
    <nav aria-label="Notebook">
      {groups.map(({ title, items }) => (
        <div className="nav-group" key={title}>
          <p>{title}</p>
          {items.map(([href, label, Icon]) => {
            const active =
              path === href ||
              (href === '/app' ? path.startsWith('/app/sessions/') : path.startsWith(href + '/'));
            return (
              <Link key={href} href={href} title={label} aria-current={active ? 'page' : undefined}>
                <Icon size={18} />
                <span>{label}</span>
              </Link>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

function NotebookFrame({ path, children }) {
  const [collapsed, setCollapsed] = useState(false);
  const section =
    groups
      .flatMap((group) => group.items)
      .find(([href]) => href === path || (href !== '/app' && path.startsWith(href + '/')))?.[1] ?? 'Session';
  return (
    <div className={'notebook-frame dark' + (collapsed ? ' compact' : '')}>
      <aside className="rail">
        <Brand />
        <NotebookLinks path={path} />
      </aside>
      <div className="notebook-body">
        <header className="notebook-bar">
          <button
            className="icon-btn collapse"
            aria-label={collapsed ? 'Expand notebook navigation' : 'Collapse notebook navigation'}
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          </button>
          <Drawer key={path} label="notebook navigation">
            <NotebookLinks path={path} />
          </Drawer>
          <span>Notebook</span>
          <ChevronRight size={14} />
          <strong>{section}</strong>
        </header>
        {children}
      </div>
    </div>
  );
}

export default function SiteFrame({ children }) {
  const path = usePathname() ?? '/';
  if (path === '/app' || path.startsWith('/app/'))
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
              <Link href="/app" className="primary">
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
