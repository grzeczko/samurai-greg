import { analytics } from '../../services/analyticsService.js';
import { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Cloud, DraftingCompass, LoaderCircle, MapPin, Music, Palette, Send } from 'lucide-react';
import { sendContactMessage } from '../../services/contactService.js';
import './contact.css';

const RECAPTCHA_SITE_KEY = import.meta.env.VITE_RECAPTCHA_SITE_KEY || '';
const RECAPTCHA_SCRIPT_ID = 'google-recaptcha-v2-script';
const RECAPTCHA_LOAD_ERROR_MESSAGE = 'reCAPTCHA could not load. Please reload the page and try again.';
const RECAPTCHA_RENDER_ERROR_MESSAGE = 'reCAPTCHA is currently unavailable. Please try again later.';

const initialFormState = {
  name: '',
  email: '',
  subject: '',
  message: '',
  contact_reference: '',
};

const OPEN_TO_ITEMS = [
  {
    icon: DraftingCompass,
    title: 'Architecture & Engineering',
    description: 'Principal and senior technical leadership roles.',
  },
  {
    icon: Cloud,
    title: 'AI & Cloud Solutions',
    description: 'Enterprise architecture and intelligent platforms.',
  },
  {
    icon: Palette,
    title: 'Product & Creative Direction',
    description: 'Innovative products and digital experiences.',
  },
  {
    icon: Music,
    title: 'Music & Media',
    description: 'Music production, video and creative collaborations.',
  },
];

function loadRecaptchaScript() {
  const resolveGrecaptcha = (resolve, reject) => {
    const grecaptcha = window.grecaptcha;

    if (!grecaptcha?.ready) {
      reject(new Error('Google reCAPTCHA loaded without grecaptcha.ready.'));
      return;
    }

    grecaptcha.ready(() => {
      if (!window.grecaptcha?.render) {
        reject(new Error('Google reCAPTCHA is ready but render is unavailable.'));
        return;
      }

      resolve(window.grecaptcha);
    });
  };

  if (window.grecaptcha?.render) {
    return Promise.resolve(window.grecaptcha);
  }

  if (window.__samuraiGregRecaptchaPromise) {
    return window.__samuraiGregRecaptchaPromise;
  }

  window.__samuraiGregRecaptchaPromise = new Promise((resolve, reject) => {
    const existingScript = document.getElementById(RECAPTCHA_SCRIPT_ID);

    if (existingScript) {
      if (existingScript.dataset.loaded === 'true') {
        resolveGrecaptcha(resolve, reject);
        return;
      }

      existingScript.addEventListener('load', () => resolveGrecaptcha(resolve, reject), { once: true });
      existingScript.addEventListener('error', () => reject(new Error('Failed to load Google reCAPTCHA script.')), { once: true });
      return;
    }

    const script = document.createElement('script');
    script.id = RECAPTCHA_SCRIPT_ID;
    script.src = 'https://www.google.com/recaptcha/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.onload = () => {
      script.dataset.loaded = 'true';
      resolveGrecaptcha(resolve, reject);
    };
    script.onerror = () => reject(new Error('Failed to load Google reCAPTCHA script.'));

    document.head.appendChild(script);

    return undefined;
  }).catch((error) => {
    window.__samuraiGregRecaptchaPromise = null;
    throw error;
  });

  return window.__samuraiGregRecaptchaPromise;
}

export default function ContactForm() {
  const captchaContainerRef = useRef(null);
  const captchaWidgetIdRef = useRef(null);
  const submissionPending = useRef(false);
  const [formData, setFormData] = useState(initialFormState);
  const [fieldErrors, setFieldErrors] = useState({});
  const [recaptchaToken, setRecaptchaToken] = useState('');
  const [isCaptchaReady, setIsCaptchaReady] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [status, setStatus] = useState(() => (
    RECAPTCHA_SITE_KEY
      ? { type: 'idle', message: '' }
      : { type: 'error', message: RECAPTCHA_RENDER_ERROR_MESSAGE }
  ));

  useEffect(() => {
    if (!RECAPTCHA_SITE_KEY) {
      return undefined;
    }

    let isMounted = true;

    loadRecaptchaScript()
      .then((grecaptcha) => {
        if (!isMounted || !captchaContainerRef.current || captchaWidgetIdRef.current !== null) {
          return;
        }

        try {
          captchaWidgetIdRef.current = grecaptcha.render(captchaContainerRef.current, {
            sitekey: RECAPTCHA_SITE_KEY,
            theme: 'dark',
            callback: token => {
              setRecaptchaToken(token);
              setFieldErrors(prev => ({ ...prev, recaptcha_token: undefined }));
            },
            'expired-callback': () => setRecaptchaToken(''),
            'error-callback': () => {
              setRecaptchaToken('');
              setStatus({
                type: 'error',
                message: 'reCAPTCHA could not verify this request. Please try again.',
              });
            },
          });
          setIsCaptchaReady(true);
        } catch (error) {
          if (import.meta.env.DEV) {
            console.error('reCAPTCHA render failed:', error);
          }

          if (!isMounted) {
            return;
          }

          setIsCaptchaReady(false);
          setStatus({
            type: 'error',
            message: RECAPTCHA_RENDER_ERROR_MESSAGE,
          });
        }
      })
      .catch((error) => {
        if (import.meta.env.DEV) {
          console.error('reCAPTCHA load failed:', error);
        }

        if (!isMounted) {
          return;
        }

        setIsCaptchaReady(false);
        setStatus({
          type: 'error',
          message: RECAPTCHA_LOAD_ERROR_MESSAGE,
        });
      });

    return () => {
      isMounted = false;
    };
  }, []);

  const resetCaptcha = () => {
    setRecaptchaToken('');

    if (window.grecaptcha && captchaWidgetIdRef.current !== null) {
      window.grecaptcha.reset(captchaWidgetIdRef.current);
    }
  };

  const handleChange = (event) => {
    const { name, value } = event.target;

    setFormData(prev => ({
      ...prev,
      [name]: value,
    }));
    setFieldErrors(prev => ({ ...prev, [name]: undefined }));
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (submissionPending.current) return;

    setFieldErrors({});
    setStatus({ type: 'idle', message: '' });

    if (!RECAPTCHA_SITE_KEY || !recaptchaToken) {
      setFieldErrors(prev => ({
        ...prev,
        recaptcha_token: ['Please complete the reCAPTCHA check.'],
      }));
      return;
    }

    const analyticsPermission = analytics.token();
    submissionPending.current = true;
    setIsSubmitting(true);

    try {
      const payload = await sendContactMessage({
        ...formData,
        recaptcha_token: recaptchaToken,
      });

      // The honeypot deliberately returns the normal success response without sending mail.
      if (!formData.contact_reference) {
        analytics.track('generate_lead', { source_surface: 'contact_page' }, analyticsPermission);
      }
      setFormData(initialFormState);
      resetCaptcha();
      setStatus({
        type: 'success',
        message: payload?.message || 'Thanks, your message has been sent.',
      });
    } catch (error) {
      setFieldErrors(error?.errors || {});
      setStatus({
        type: 'error',
        message: error instanceof Error ? error.message : 'Unable to send your message right now.',
      });
      resetCaptcha();
    } finally {
      submissionPending.current = false;
      setIsSubmitting(false);
    }
  };

  const renderFieldError = (field) => {
    const error = fieldErrors[field]?.[0];

    if (!error) {
      return null;
    }

    return <p id={`contact-error-${field}`} className="contact-field-error">{error}</p>;
  };

  return (
    <section id="contact" tabIndex={-1} aria-labelledby="contact-heading" className="contact-shell">
      <header className="contact-heading">
        <p className="contact-eyebrow">CONTACT</p>
        <h1 id="contact-heading">Let's Connect</h1>
        <p>Great things begin with a conversation.</p>
      </header>

      <div className="contact-panel">
        <div className="contact-panel__form">
          {status.message && (
            <div
              role={status.type === 'error' ? 'alert' : 'status'}
              className={`mb-5 flex gap-3 rounded-sm border px-4 py-3 text-sm font-medium ${status.type === 'success' ? 'border-emerald-300/40 bg-emerald-500/10 text-emerald-100' : 'border-rose-300/40 bg-rose-500/10 text-rose-100'}`}
            >
              {status.type === 'success' ? <CheckCircle2 className="mt-0.5 shrink-0" size={17} aria-hidden="true" /> : <AlertCircle className="mt-0.5 shrink-0" size={17} aria-hidden="true" />}
              <span>{status.message}</span>
            </div>
          )}

          <form onSubmit={handleSubmit} autoComplete="off" className="contact-form">
            <div>
              <label htmlFor="contact-name">
                Name
              </label>
              <input
                id="contact-name"
                name="name"
                aria-invalid={fieldErrors.name?.length ? true : undefined}
                aria-describedby={fieldErrors.name?.length ? 'contact-error-name' : undefined}
                type="text"
                autoComplete="name"
                value={formData.name}
                onChange={handleChange}
                disabled={isSubmitting}
                placeholder="Your Name"
                required
              />
              {renderFieldError('name')}
            </div>

            <div>
              <label htmlFor="contact-email">
                Email
              </label>
              <input
                id="contact-email"
                name="email"
                aria-invalid={fieldErrors.email?.length ? true : undefined}
                aria-describedby={fieldErrors.email?.length ? 'contact-error-email' : undefined}
                type="email"
                autoComplete="email"
                value={formData.email}
                onChange={handleChange}
                disabled={isSubmitting}
                placeholder="you@example.com"
                required
              />
              {renderFieldError('email')}
            </div>

            <div className="contact-form__wide">
              <label htmlFor="contact-subject">
                Subject
              </label>
              <input
                id="contact-subject"
                name="subject"
                aria-invalid={fieldErrors.subject?.length ? true : undefined}
                aria-describedby={fieldErrors.subject?.length ? 'contact-error-subject' : undefined}
                type="text"
                value={formData.subject}
                onChange={handleChange}
                disabled={isSubmitting}
                placeholder="Role, project, collaboration, or question"
              />
              {renderFieldError('subject')}
            </div>

            <div className="hidden" aria-hidden="true">
              <label htmlFor="contact-reference">Leave this field empty</label>
              <input
                id="contact-reference"
                name="contact_reference"
                type="text"
                tabIndex={-1}
                autoComplete="off"
                data-1p-ignore="true"
                data-lpignore="true"
                data-form-type="other"
                spellCheck="false"
                value={formData.contact_reference}
                onChange={handleChange}
              />
            </div>

            <div className="contact-form__wide">
              <label htmlFor="contact-message">
                Message
              </label>
              <textarea
                id="contact-message"
                name="message"
                aria-invalid={fieldErrors.message?.length ? true : undefined}
                aria-describedby={fieldErrors.message?.length ? 'contact-error-message' : undefined}
                rows={6}
                value={formData.message}
                onChange={handleChange}
                disabled={isSubmitting}
                placeholder="Tell me about the role, project, or collaboration."
                required
              />
              {renderFieldError('message')}
            </div>

            <div className="contact-form__wide">
              <div ref={captchaContainerRef} className="contact-captcha" />
              {renderFieldError('recaptcha_token')}
            </div>

            <div className="contact-form__wide">
              <button
                type="submit"
                disabled={isSubmitting || !isCaptchaReady || !recaptchaToken}
                className="contact-submit"
              >
                {isSubmitting ? <LoaderCircle className="animate-spin" size={18} aria-hidden="true" /> : <Send size={18} aria-hidden="true" />}
                {isSubmitting ? 'Sending...' : 'Send Message'}
              </button>
            </div>
          </form>
        </div>

        <aside className="contact-opportunities" aria-labelledby="contact-opportunities-heading">
          <h2 id="contact-opportunities-heading">Open to Opportunities</h2>
          <ul role="list">
            {OPEN_TO_ITEMS.map(({ icon: Icon, title, description }) => (
              <li key={title}>
                <Icon size={20} strokeWidth={1.6} aria-hidden="true" />
                <div>
                  <h3>{title}</h3>
                  <p>{description}</p>
                </div>
              </li>
            ))}
          </ul>

          <div className="contact-invitation">
            <h2>Let's Build Something Meaningful</h2>
            <p>Whether you're looking for technical leadership, building an ambitious product, or exploring a creative collaboration, I'd love to hear from you.</p>
            <p className="contact-location"><MapPin size={16} aria-hidden="true" /> Based in Nashville, Tennessee.</p>
          </div>
        </aside>
      </div>
    </section>
  );
}
