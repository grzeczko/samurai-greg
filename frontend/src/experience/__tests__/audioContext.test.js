import { describe, it, expect, vi } from 'vitest';
import { createQuestAudioContext, authorizeQuestAudio } from '../audioContext.js';

describe('owned gesture audio context', () => {
  it('ignores late visibility calls after close but preserves errors on live contexts', async () => {
    const resume = vi.fn(() => Promise.resolve()), suspend = vi.fn(() => Promise.resolve());
    class Context { state = 'suspended'; resume = resume; suspend = suspend; }
    let enabled = true;
    const context = createQuestAudioContext(Context, { get: () => enabled });
    await context.resume(); expect(resume).not.toHaveBeenCalled();
    authorizeQuestAudio(context);
    await context.resume(); expect(resume).toHaveBeenCalledOnce();
    enabled = false;
    await context.resume(); expect(resume).toHaveBeenCalledOnce();
    enabled = true;
    context.state = 'closed'; await context.resume(); await context.suspend();
    expect(resume).toHaveBeenCalledOnce(); expect(suspend).not.toHaveBeenCalled();
    context.state = 'suspended'; resume.mockRejectedValueOnce(new Error('Gesture required'));
    await expect(context.resume()).rejects.toThrow('Gesture required');
  });

  it('shares stalled and denied frame retries but lets a new gesture supersede them', async () => {
    const first = Promise.withResolvers();
    const denied = new DOMException('Gesture required', 'NotAllowedError');
    const resume = vi.fn().mockReturnValueOnce(first.promise)
      .mockRejectedValueOnce(denied).mockResolvedValueOnce();
    class Context { state = 'suspended'; resume = resume; suspend = vi.fn(); }
    const context = createQuestAudioContext(Context, { get: () => true });
    authorizeQuestAudio(context);
    const pending = context.resume();
    expect(context.resume()).toBe(pending);
    authorizeQuestAudio(context);
    const retry = context.resume();
    await expect(retry).rejects.toBe(denied);
    first.resolve();
    await pending;
    expect(context.resume()).toBe(retry);
    expect(resume).toHaveBeenCalledTimes(2);
    authorizeQuestAudio(context);
    await context.resume();
    expect(resume).toHaveBeenCalledTimes(3);
  });
});
