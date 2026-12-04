// Injected into a careers tab: resolve with the page once its DOM has stopped changing — the list a script draws
// after load is there, the spinner is gone. Self-contained on purpose: scripting.executeScript serialises this
// function, so it may reference nothing outside itself. Chrome awaits the returned promise.

export interface PageSnapshot { url: string; html: string; title: string; settledIn: number }

export function settleAndSnapshot(quietMs: number, maxWaitMs: number): Promise<PageSnapshot> {
  return new Promise((resolve) => {
    const t0 = Date.now();
    let finished = false;
    let quiet: ReturnType<typeof setTimeout> | undefined;
    const done = () => {
      if (finished) return; finished = true;
      if (quiet) clearTimeout(quiet);
      observer.disconnect();
      resolve({ url: location.href, html: document.documentElement.outerHTML, title: document.title, settledIn: Date.now() - t0 });
    };
    const bump = () => { if (quiet) clearTimeout(quiet); quiet = setTimeout(done, quietMs); };
    const observer = new MutationObserver(bump);
    observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true, attributes: false });
    if (document.readyState === "complete") bump();
    else window.addEventListener("load", bump, { once: true });
    setTimeout(done, maxWaitMs);
  });
}
