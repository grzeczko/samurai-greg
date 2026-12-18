import { audioPreference } from './audioPreference.js';

// Phaser calls resume on every focused frame. Share a pending request until
// a fresh gesture can retry it, even if the browser never settled the first.
const authorized = new WeakMap();

export function authorizeQuestAudio(context) {
  if (context) authorized.set(context, null);
}

// Supplied through Phaser's public AudioConfig.context option, only on game
// entry. Phaser's delayed iOS visibility workaround can outlive Game.destroy;
// late resume/suspend requests on our retired context must be harmless.
// Initial async loading must not enqueue an autoplay resume before a game gesture.
export function createQuestAudioContext(Context = globalThis.AudioContext || globalThis.webkitAudioContext, preference = audioPreference) {
  if (!Context) return undefined;
  const context = new Context();
  for (const method of ['resume', 'suspend']) {
    const original = context[method].bind(context);
    context[method] = () => {
      if (context.state === 'closed' || (method === 'resume' && (!authorized.has(context) || preference.get() !== true))) return Promise.resolve();
      if (method === 'resume' && authorized.get(context)) return authorized.get(context);
      if (method === 'suspend' && authorized.has(context)) authorized.set(context, null);
      const request = original().catch(error => {
        // Do not conceal real autoplay / device failures on a live context.
        if (context.state !== 'closed') throw error;
      });
      if (method === 'resume') {
        authorized.set(context, request);
        const clear = () => {
          if (authorized.get(context) === request) authorized.set(context, null);
        };
        // Phaser's focus handler ignores the promise. Keep a policy denial
        // until the next gesture, and still reject for callers awaiting it.
        request.then(clear, error => {
          if (error?.name !== 'NotAllowedError') clear();
        });
      }
      return request;
    };
  }
  return context;
}
