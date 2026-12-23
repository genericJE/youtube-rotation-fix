const TIMEOUT_MS = 10_000;
let close: (() => void) | null = null;

/** Covers the page until the next tap, which is then handed to `onTap`. */
export function promptForTap(onTap: () => void): void {
  close?.();
  const host = document.createElement('div');
  host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647';
  const button = document.createElement('button');
  button.textContent = 'Tap anywhere to fix rotation';
  button.style.cssText = [
    'all:initial', 'position:absolute', 'inset:0', 'display:grid', 'place-items:center',
    'background:rgba(0,0,0,.75)', 'color:#fff', 'font:600 20px/1.4 system-ui,sans-serif',
    'text-align:center',
  ].join(';');
  // Closed shadow root: YouTube's styles stay out.
  host.attachShadow({ mode: 'closed' }).append(button);

  const timer = setTimeout(() => close?.(), TIMEOUT_MS);
  close = () => {
    clearTimeout(timer);
    host.remove();
    close = null;
  };
  host.addEventListener('click', (event) => {
    event.stopPropagation();
    close?.();
    onTap();
  });
  document.documentElement.append(host);
}
