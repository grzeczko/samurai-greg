import { useId, useLayoutEffect, useRef } from 'react';
import { Keyboard, X } from 'lucide-react';
import { KEYBOARD_GUIDE } from '../game/input/keyboardGuide.js';
import { fullscreenChangeEvents, fullscreenElement } from '../experience/fullscreen.js';
import './desktop-controls.css';

const arrowNames = { '←': 'Left arrow', '→': 'Right arrow', '↑': 'Up arrow', '↓': 'Down arrow' };
const briefingCommands = new Set(['left', 'right', 'jump', 'dash', 'attack', 'throw', 'defend', 'pause']);

function Command({ label, keys, note }) {
  return <div className="keyboard-guide__command">
    <dt>{label}{note && <span className="keyboard-guide__note"> ({note})</span>}</dt>
    <dd>{keys.map(key => <kbd key={key} aria-label={arrowNames[key]}>{key}</kbd>)}</dd>
  </div>;
}

export function KeyboardGuide({ compact = false }) {
  if (compact) {
    const commands = KEYBOARD_GUIDE.flatMap(group => group.commands).filter(command => briefingCommands.has(command.id));
    return <dl className="keyboard-guide__compact">
      {commands.map(command => <Command key={command.id} {...command} note={undefined} />)}
    </dl>;
  }
  return <div className="keyboard-guide">
    {KEYBOARD_GUIDE.map(({ heading, commands }) => <section key={heading}>
      <h3>{heading}</h3>
      <dl>{commands.map(command => <Command key={command.id} {...command} />)}</dl>
    </section>)}
  </div>;
}

export function ControlsButton({ onClick, disabled = false, className = 'quest-fullscreen-open', label = 'Controls' }) {
  const stopActivationKey = event => {
    if (event.key === 'Enter' || event.key === ' ') event.stopPropagation();
  };
  return <button type="button" className={`quest-controls-button ${className}`} data-open-quest-controls
    aria-haspopup="dialog" onClick={onClick} disabled={disabled}
    onKeyDown={stopActivationKey} onKeyUp={stopActivationKey}>
    <Keyboard size={17} aria-hidden="true" /> {label}
  </button>;
}

export function ControlsDialog({ onClose, showRankedClockNote = false }) {
  const heading = useId();
  const dialog = useRef(null);
  const close = useRef(null);
  const reader = useRef(null);

  useLayoutEffect(() => {
    const element = dialog.current;
    if (!element.open) element.showModal();
    close.current.focus({ preventScroll: true });
    const fullscreen = fullscreenElement();
    if (!fullscreen) return;

    // Some browsers handle Escape themselves before the dialog receives a key event.
    const closeOnNativeExit = () => {
      if (fullscreenElement() !== fullscreen && element.open) element.close();
    };
    fullscreenChangeEvents.forEach(type => document.addEventListener(type, closeOnNativeExit));
    return () => fullscreenChangeEvents.forEach(type => document.removeEventListener(type, closeOnNativeExit));
  }, []);

  return <dialog ref={dialog} className="quest-controls-dialog" data-quest-controls-dialog
    aria-labelledby={heading} onClose={onClose}
    onCancel={event => {
      event.preventDefault();
      dialog.current.close();
    }}
    onKeyDown={event => {
      event.stopPropagation();
      if (event.key === 'Escape') event.preventDefault();
      if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
      event.preventDefault();
      const next = document.activeElement === close.current ? reader.current : close.current;
      next.focus({ preventScroll: true });
    }}
    onKeyUp={event => {
      event.stopPropagation();
      if (event.key === 'Escape') dialog.current.close();
    }}>
    <header>
      <h2 id={heading}><Keyboard size={22} aria-hidden="true" /> Keyboard controls</h2>
      <button type="button" ref={close} className="quest-fullscreen-open" aria-label="Close keyboard controls"
        onClick={() => dialog.current.close()}>
        <X size={22} aria-hidden="true" />
      </button>
    </header>
    <div className="quest-controls-dialog__reader" tabIndex={0} ref={reader}>
      <KeyboardGuide />
      {showRankedClockNote && <p className="quest-controls-dialog__clock">An active ranked timer keeps running while you read.</p>}
    </div>
  </dialog>;
}
