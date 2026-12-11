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
});
