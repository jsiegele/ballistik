// Haftungsausschluss: erscheint beim Start, bis er einmal bestätigt wurde, danach nur noch über die Einstellungen.
import { state, changed } from '../store.js';
import { $ } from '../ui.js';

export function remindTerms() {
  if (!state.termsAccepted) $('terms').showModal();
}

export function initTerms() {
  $('open-terms').addEventListener('click', () => $('terms').showModal());
  $('terms').addEventListener('cancel', (e) => e.preventDefault());
  $('terms-ok').addEventListener('click', () => {
    state.termsAccepted = true;
    changed();
    $('terms').close();
  });
}
