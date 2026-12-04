import { act, renderHook } from '@testing-library/react';

const READY_EVENT = 'hds-cookie-consent-ready';

// Module-level state tracks the event, so each test needs a fresh module
const loadHook = async () => (await import('../useCookieConsentReady')).default;

describe('useCookieConsentReady', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('is false until the ready event fires, then true', async () => {
    const useCookieConsentReady = await loadHook();
    const { result } = renderHook(() => useCookieConsentReady());
    expect(result.current).toBe(false);

    act(() => {
      window.dispatchEvent(new Event(READY_EVENT));
    });
    expect(result.current).toBe(true);
  });

  it('is true on mount when the event fired before mounting', async () => {
    const useCookieConsentReady = await loadHook();
    window.dispatchEvent(new Event(READY_EVENT));

    const { result } = renderHook(() => useCookieConsentReady());
    expect(result.current).toBe(true);
  });

  it('removes its event listener on unmount', async () => {
    const useCookieConsentReady = await loadHook();
    const addSpy = vi.spyOn(window, 'addEventListener');
    const removeSpy = vi.spyOn(window, 'removeEventListener');

    const { unmount } = renderHook(() => useCookieConsentReady());
    const added = addSpy.mock.calls.find(([name]) => name === READY_EVENT);
    unmount();

    expect(removeSpy).toHaveBeenCalledWith(READY_EVENT, added[1]);
    addSpy.mockRestore();
    removeSpy.mockRestore();
  });
});
