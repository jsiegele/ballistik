// Lizenztexte in den Einstellungen. Sie stehen in der App statt hinter einem Link, damit man am iPhone wieder zurückfindet.
import { $ } from '../ui.js';

export function initAbout() {
  $('licenses').addEventListener('toggle', async () => {
    if ($('license-text').textContent) return;
    const response = await fetch('licenses.txt');
    $('license-text').textContent = await response.text();
  });
}
