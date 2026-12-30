'use client';
import { useRef, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, BadgeCheck, Camera, ClipboardList, UserRound, UsersRound } from 'lucide-react';

const spaces = [
  {
    label: 'Player',
    icon: UserRound,
    title: 'Keep your first read.',
    copy: 'Choose your action before the outcome appears. After the replay, save one cue to try at your next training session.',
    href: '/notebook/practice',
    action: 'Open field practice',
  },
  {
    label: 'Coach',
    icon: UsersRound,
    title: 'Put a decision to your squad.',
    copy: 'Select a permitted range, invite your players and discuss the first read with those who choose to share it.',
    href: '/coaches',
    action: 'Read the coach guide',
  },
  {
    label: 'Camera contributor',
    icon: Camera,
    title: 'Bring another angle.',
    copy: 'Accept the organizer’s invitation, review the filming terms and share your recording. You can withdraw your contribution from your notebook.',
    href: '/notebook/contributions',
    action: 'View my contributions',
  },
];

function Board({ mode }) {
  return (
    <div className={'board-panel board-' + mode} aria-hidden="true">
      <div className="board-pitch">
        <div className="center-circle" />
        <i />
        <i />
        <i />
        <i />
        <i />
        <div className="board-symbol">
          {mode === 0 ? <UserRound /> : mode === 1 ? <ClipboardList /> : <Camera />}
        </div>
      </div>
    </div>
  );
}

export default function TrainingSpaces() {
  const [index, setIndex] = useState(0);
  const buttons = useRef([]);
  const space = spaces[index];
  function onKey(event) {
    let next;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown':
        next = (index + 1) % spaces.length;
        break;
      case 'ArrowLeft':
      case 'ArrowUp':
        next = (index + spaces.length - 1) % spaces.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = spaces.length - 1;
        break;
      default:
        return;
    }
    event.preventDefault();
    setIndex(next);
    buttons.current[next].focus();
  }
  return (
    <section className="spaces shell">
      <p className="section-label">
        <BadgeCheck size={17} />
        On the pitch
      </p>
      <h2>Find your role.</h2>
      <div role="tablist" aria-label="Your role" className="role-tabs">
        {spaces.map(({ label, icon: Icon }, i) => (
          <button
            type="button"
            key={label}
            role="tab"
            id={'role-' + i}
            aria-label={label}
            aria-selected={index === i}
            tabIndex={index === i ? 0 : -1}
            aria-controls="role-panel"
            ref={(node) => {
              buttons.current[i] = node;
            }}
            onKeyDown={onKey}
            onClick={() => setIndex(i)}
          >
            <Icon size={20} aria-hidden="true" />
            <span>{label}</span>
          </button>
        ))}
      </div>
      <div id="role-panel" role="tabpanel" aria-labelledby={'role-' + index} className="role-panel">
        <div>
          <h3>{space.title}</h3>
          <p>{space.copy}</p>
          <Link href={space.href} className="primary">
            {space.action} <ArrowRight size={16} />
          </Link>
        </div>
        <Board mode={index} />
      </div>
    </section>
  );
}
