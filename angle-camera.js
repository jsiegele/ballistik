// Winkelmessung über die Rückkamera: Fadenkreuz aufs Ziel, Neigung kommt vom Lagesensor.

// Höhenwinkel der Kamera-Achse (−z des Geräts) aus den W3C-Eulerwinkeln β/γ.
// Unabhängig davon, ob das Handy hoch oder quer gehalten wird.
export function cameraElevationDeg(betaDeg, gammaDeg) {
  const rad = Math.PI / 180;
  return Math.asin(-Math.cos(betaDeg * rad) * Math.cos(gammaDeg * rad)) / rad;
}

const SMOOTHING = 0.15; // Tiefpass gegen Handzittern

export async function openAngleCamera(onTake) {
  if (!window.isSecureContext) {
    alert('Kamera und Lagesensor brauchen HTTPS (oder localhost). Siehe README, Abschnitt „Starten“.');
    return;
  }
  const overlay = document.createElement('div');
  overlay.className = 'angle-camera';
  overlay.innerHTML = `
    <video autoplay playsinline muted></video>
    <svg viewBox="-50 -50 100 100" aria-hidden="true">
      <circle r="14" fill="none"/>
      <line x1="-48" y1="0" x2="-4" y2="0"/><line x1="4" y1="0" x2="48" y2="0"/>
      <line x1="0" y1="-48" x2="0" y2="-4"/><line x1="0" y1="4" x2="0" y2="48"/>
    </svg>
    <div class="angle-top">
      <div class="angle-readout">–,–°</div>
      <div data-status="sensor">Warte auf Lagesensor …</div>
      <div data-status="camera">Kamera wird gestartet …</div>
    </div>
    <div class="angle-buttons">
      <button type="button" data-action="cancel">Abbrechen</button>
      <button type="button" data-action="take" disabled>Übernehmen</button>
    </div>`;
  document.body.append(overlay);

  const readout = overlay.querySelector('.angle-readout');
  const sensorStatus = overlay.querySelector('[data-status=sensor]');
  const cameraStatus = overlay.querySelector('[data-status=camera]');
  const takeButton = overlay.querySelector('[data-action=take]');
  let angle = null;
  let stream = null;
  let closed = false;

  const onOrientation = (e) => {
    if (e.beta === null) return;
    const raw = cameraElevationDeg(e.beta, e.gamma);
    angle = angle === null ? raw : angle + (raw - angle) * SMOOTHING;
    readout.textContent = `${angle >= 0 ? '+' : ''}${angle.toFixed(1).replace('.', ',')}°`;
    sensorStatus.textContent = '';
    takeButton.disabled = false;
  };
  window.addEventListener('deviceorientation', onOrientation);
  // iOS (und neuere Chromes) wollen eine Freigabe. Nicht darauf warten: das Promise löst nicht überall auf,
  // und der Aufruf muss vor dem ersten await stehen, damit er als Nutzergeste zählt.
  DeviceOrientationEvent.requestPermission?.().then((result) => {
    if (result !== 'granted') sensorStatus.textContent = 'Lagesensor nicht freigegeben.';
  }).catch(() => {});
  const sensorTimeout = setTimeout(() => {
    if (angle === null) {
      sensorStatus.textContent = 'Kein Lagesensor – nur am Handy. In Brave: Schloss-Symbol → Website-Einstellungen → Bewegungssensoren erlauben.';
    }
  }, 2000);

  // Vor dem await verdrahten, damit „Abbrechen“ auch bei hängender Kamera-Abfrage funktioniert.
  const close = () => {
    closed = true;
    clearTimeout(sensorTimeout);
    window.removeEventListener('deviceorientation', onOrientation);
    stream?.getTracks().forEach((t) => t.stop());
    overlay.remove();
  };
  overlay.querySelector('[data-action=cancel]').addEventListener('click', close);
  takeButton.addEventListener('click', () => {
    onTake(Math.round(angle));
    close();
  });

  try {
    const s = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false });
    if (closed) return s.getTracks().forEach((t) => t.stop());
    stream = s;
    const video = overlay.querySelector('video');
    video.srcObject = stream;
    await video.play();
    cameraStatus.textContent = '';
  } catch (err) {
    cameraStatus.textContent = `Kamera nicht verfügbar: ${err.name}${err.message ? ` – ${err.message}` : ''}. Winkel wird trotzdem gemessen.`;
  }
}
