// Einstieg: Navigation und Neuzeichnen des sichtbaren Bereichs.
import { solve, stabilityFactor, muzzleVelocity } from './core/ballistics.js';
import { state, activeProfile, solverConditions, onChange } from './store.js';
import { $, fmt, bindInputs, syncInputs } from './ui.js';
import { initShot, renderShot, fitDistanceSlider } from './views/shot.js';
import { initPath, renderPath } from './views/path.js';
import { initReticle, renderReticle } from './views/reticle.js';
import { initRange, renderRange, renderLog } from './views/range.js';
import { initProfiles, renderProfiles, openProfiles } from './views/profiles.js';
import { mayLeaveForm } from './views/profile-form.js';
import { initCalculate, renderCalculate, showNoResult } from './views/calculate.js';
import { initSimple } from './views/simple.js';
import { initBackup, remindBackup } from './views/backup.js';
import { initCheck } from './views/check.js';
import { initSetup } from './views/setup.js';
import { initSettings, applySettings } from './views/settings.js';

const VIEWS = { shot: renderShot, path: renderPath, reticle: renderReticle, range: renderRange, profiles: renderProfiles };

function currentView() {
  const name = location.hash.slice(1);
  if (state.settings.simple && name !== 'profiles') return 'shot';
  return VIEWS[name] ? name : 'shot';
}

function shotResult() {
  const profile = activeProfile(), conditions = solverConditions();
  const { distance } = state.conditions;
  if (distance === 0) throw new Error('Stell zuerst die Entfernung ein.');
  const [row] = solve(profile, conditions, [distance]);
  const [windier] = solve(profile, { ...conditions, windSpeed: conditions.windSpeed + 1 }, [distance]);
  const v0 = muzzleVelocity(profile, conditions.powderTempC ?? conditions.tempC);
  return {
    row,
    windPerMs: row.reached && windier.reached ? windier.windageMrad - row.windageMrad : 0,
    stability: stabilityFactor(profile, v0, conditions.tempC, conditions.pressureHpa),
    pressureHpa: conditions.pressureHpa,
  };
}

function render() {
  const profile = activeProfile(), view = currentView();
  applySettings();
  fitDistanceSlider();
  syncInputs();
  $('head-name').textContent = profile.name;
  $('head-detail').textContent = `Einschuss ${fmt(profile.zeroRangeM, 0)} m${profile.zeroHeightCm ? `, ${fmt(profile.zeroHeightCm)} cm hoch` : ''}`;
  $('error').hidden = true;
  renderCalculate();
  try {
    if (view === 'profiles') renderProfiles(); // auch wenn das Profil nicht rechenbar ist, sonst ließe es sich nicht korrigieren
    const result = shotResult();
    if (view !== 'profiles') VIEWS[view](result);
  } catch (error) {
    $('error').hidden = false;
    $('error').textContent = error.message;
    showNoResult();
  }
}

let shownView = null;

function navigate() {
  const view = currentView();
  if (view === shownView) return; // auch nach dem Zurückspringen unten: das Formular bleibt, wie es war
  if (shownView === 'profiles' && !mayLeaveForm()) { location.hash = 'profiles'; return; }
  shownView = view;
  for (const section of document.querySelectorAll('.view')) section.hidden = section.id !== `view-${view}`;
  for (const link of document.querySelectorAll('nav a')) {
    if (link.hash === `#${view}`) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  if (view === 'profiles') openProfiles();
  if (view === 'range') renderLog();
  scrollTo(0, 0);
  render();
}

bindInputs();
initShot();
initCalculate();
initPath();
initReticle();
initRange();
initProfiles();
initSettings();
initSimple();
initBackup();
initCheck();
initSetup();
$('open-profiles').addEventListener('click', () => { location.hash = 'profiles'; });
onChange(render);
window.addEventListener('hashchange', navigate);
window.addEventListener('resize', render);
document.fonts.ready.then(() => { navigate(); remindBackup(); });

// In der Android-App liegen alle Dateien lokal; der Service Worker ist nur für die Browser-Version.
if ('serviceWorker' in navigator && !window.Capacitor) navigator.serviceWorker.register('sw.js');
