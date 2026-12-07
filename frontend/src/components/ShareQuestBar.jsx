import { analytics } from '../services/analyticsService.js';
import { useEffect, useId, useRef, useState } from 'react';
import { Copy, Mail, Share2, X } from 'lucide-react';
import { canonicalUrl, getRouteMeta } from '../seo.js';
import { shareBrands } from './shareBrands.js';
import './share-quest.css';

const destinations = {
  experience: { label: 'Interactive experience', path: '/' },
  resume: { label: 'Professional résumé', path: '/resume' },
};

function shareData(destination, achievement) {
  if (achievement) return { ...achievement, url: canonicalUrl('/') };
  const { path } = destinations[destination];
  const { title, description } = getRouteMeta(path);
  return { title, text: description, url: canonicalUrl(path) };
}

function shareLinks({ title, text, url }) {
  const address = encodeURIComponent(url);
  const message = encodeURIComponent(text);
  return [
    ['LinkedIn', `https://www.linkedin.com/sharing/share-offsite/?url=${address}`],
    ['X', `https://twitter.com/intent/tweet?text=${message}&url=${address}`],
    ['Facebook', `https://www.facebook.com/sharer/sharer.php?u=${address}`],
    ['Reddit', `https://www.reddit.com/submit?url=${address}&title=${message}`],
    ['WhatsApp', `https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`],
    ['Email', `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(`${text}\n\n${url}`)}`],
  ];
}

function canShare(data) {
  try {
    return typeof navigator.share === 'function' && (navigator.canShare?.(data) ?? true);
  } catch {
    return false;
  }
}

export default function ShareQuestBar({ defaultDestination = 'experience', achievement, onActionHover, onActionPress }) {
  const [destination, setDestination] = useState(defaultDestination);
  const [feedback, setFeedback] = useState(null);
  const manualLink = useRef(null);
  const group = useId();
  const data = shareData(destination, achievement);
  const copyLabel = achievement ? 'Copy achievement and link' : 'Copy link';
  const clipboardText = achievement ? `${data.text}\n\n${data.url}` : data.url;
  const message = feedback?.url === data.url ? feedback.text : '';
  const manualCopy = feedback?.url === data.url && feedback.manual;
  const actionEvents = { onPointerEnter: onActionHover, onFocus: onActionHover, onClick: onActionPress };
  const copy = async () => {
    onActionPress?.();
    const permission = analytics.token();
    try {
      await navigator.clipboard.writeText(clipboardText);
      analytics.track('share', { method: 'clipboard', content_type: achievement ? 'achievement' : destination }, permission);
      setFeedback({ url: data.url, text: achievement ? 'Achievement and link copied' : 'Link copied' });
    } catch {
      setFeedback({ url: data.url, text: achievement ? 'Copy the achievement from the field below.' : 'Copy the link from the field below.', manual: true });
    }
  };

  useEffect(() => {
    if (manualCopy) {
      manualLink.current?.focus();
      manualLink.current?.select();
    }
  }, [feedback, manualCopy]);

  return <div className="share-options">
    {achievement ? <p className="share-achievement-text">{achievement.text}</p> : <fieldset className="share-destinations">
      <legend className="sr-only">Link to share</legend>
      {Object.entries(destinations).map(([value, { label }]) => <label key={value}>
        <input type="radio" name={group} checked={destination === value} onChange={() => {
          setDestination(value);
          setFeedback(null);
        }} />
        <span>{label}</span>
      </label>)}
    </fieldset>}
    {canShare(data) && <button className="share-trigger" type="button" onClick={async () => {
      const permission = analytics.token();
      try {
        await navigator.share(data);
        analytics.track('share', { method: 'native', content_type: achievement ? 'achievement' : destination }, permission);
      } catch {
        setFeedback({ url: data.url, text: 'Choose a sharing option below.' });
      }
    }}><Share2 size={17} aria-hidden="true" /> Share via device</button>}
    <div className="share-platforms">
      {shareLinks(data).map(([name, href]) => <a key={name} href={href} {...actionEvents}
        target={name === 'Email' ? undefined : '_blank'} rel={name === 'Email' ? undefined : 'noreferrer'}
        aria-label={name === 'Email' ? 'Share by email' : `Share on ${name}`} title={name}>
        {name === 'Email' ? <Mail size={20} aria-hidden="true" /> : <svg width="20" height="20" viewBox="0 0 24 24" aria-hidden="true">
          <path fill="currentColor" d={shareBrands[name]} />
        </svg>}
      </a>)}
      <button type="button" title={copyLabel} aria-label={copyLabel} onPointerEnter={onActionHover} onFocus={onActionHover} onClick={copy}>
        <Copy size={19} aria-hidden="true" />
      </button>
    </div>
    <p className="share-feedback" role="status">{message}</p>
    {manualCopy && (achievement
      ? <textarea ref={manualLink} className="share-manual-link" aria-label="Achievement and link to copy" readOnly
        value={clipboardText} onFocus={event => event.currentTarget.select()} rows={4} />
      : <input ref={manualLink} className="share-manual-link" aria-label="Link to copy" readOnly
        value={clipboardText} onFocus={event => event.currentTarget.select()} />)}
  </div>;
}

function ShareDialog({ defaultDestination, achievement, onClose }) {
  const heading = useId();
  const subtitle = useId();
  const dialog = useRef(null);
  const close = useRef(null);
  useEffect(() => {
    const element = dialog.current;
    if (!element.open) element.showModal();
    close.current.focus({ preventScroll: true });
  }, []);

  return <dialog ref={dialog} className="share-dialog" aria-labelledby={heading} aria-describedby={subtitle}
    onClose={onClose} onClick={event => {
      if (event.target === event.currentTarget) event.currentTarget.close();
    }}>
    <div className="share-dialog-content">
      <button ref={close} className="share-dialog-close" type="button" aria-label="Close sharing" onClick={() => dialog.current.close()}>
        <X size={20} aria-hidden="true" />
      </button>
      <h2 id={heading}>{achievement ? 'Share Achievement' : 'Share My Résumé'}</h2>
      <p id={subtitle}>Pass the story onward.</p>
      <ShareQuestBar defaultDestination={defaultDestination} achievement={achievement} />
    </div>
  </dialog>;
}

export function ShareAction({ className = '', defaultDestination = 'resume', achievement, chooseDestination = false, onActionHover, onActionPress }) {
  const [open, setOpen] = useState(false);
  const trigger = useRef(null);
  const sharingNatively = useRef(false);
  const label = achievement ? 'Share Achievement' : 'Share Résumé';

  const activate = async () => {
    if (sharingNatively.current) return;
    onActionPress?.();
    const data = shareData(defaultDestination, achievement);
    if (!chooseDestination && matchMedia('(hover: none) and (pointer: coarse)').matches && canShare(data)) {
      sharingNatively.current = true;
      const permission = analytics.token();
      try {
        await navigator.share(data);
        analytics.track('share', { method: 'native', content_type: achievement ? 'achievement' : defaultDestination }, permission);
        return;
      } catch {
        // Offer the sharing options after dismissal or failure.
      } finally {
        sharingNatively.current = false;
      }
    }
    setOpen(true);
  };

  return <>
    <button ref={trigger} type="button" className={`share-trigger ${className}`} aria-label={label} aria-haspopup="dialog" title={label}
      onClick={activate} onPointerEnter={onActionHover} onFocus={onActionHover}>
      <Share2 size={17} aria-hidden="true" /><span>{label}</span>
    </button>
    {open && <ShareDialog defaultDestination={defaultDestination} achievement={achievement} onClose={() => {
      setOpen(false);
      trigger.current?.focus({ preventScroll: true });
    }} />}
  </>;
}
