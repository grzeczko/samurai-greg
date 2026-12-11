import { audioPreference } from './audioPreference.js';

const authorized = new WeakSet();

export function authorizeQuestAudio(context) {
  if (context) authorized.add(context);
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
      return original().catch(error => {
        // Do not conceal real autoplay / device failures on a live context.
        if (context.state !== 'closed') throw error;
      });
    };
  }
  return context;
}
