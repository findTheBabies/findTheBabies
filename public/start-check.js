// If the site's code can't download (weak signal, dropped connection), say so and offer a retry,
// instead of leaving buttons that do nothing. Loaded separately so it works when the rest doesn't.
(() => {
  'use strict';
  const WAIT_MS = 15000;
  function offerRetry() {
    if (document.documentElement.hasAttribute('data-started') || document.getElementById('start-help')) return;
    const box = document.createElement('div');
    box.id = 'start-help';
    box.setAttribute('role', 'alert');
    const text = document.createElement('p');
    text.textContent = "This page hasn't finished loading. Check your connection, then try again. If a child is in danger, call 911.";
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'button small light';
    button.textContent = 'Try again';
    button.addEventListener('click', () => location.reload());
    box.append(text, button);
    document.body.prepend(box);
  }
  addEventListener('error', (event) => { if (event.target instanceof HTMLScriptElement && event.target.type === 'module') offerRetry(); }, true);
  setTimeout(offerRetry, WAIT_MS);
})();
