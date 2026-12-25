// Winkel und Schussrichtung über die Rückkamera: Fadenkreuz aufs Ziel, Werte kommen vom Lagesensor/Kompass.

// Höhenwinkel der Kamera-Achse (−z des Geräts) aus den W3C-Eulerwinkeln β/γ.
// Unabhängig davon, ob das Handy hoch oder quer gehalten wird.
export function cameraElevationDeg(betaDeg, gammaDeg) {
  const rad = Math.PI / 180;
  return Math.asin(-Math.cos(betaDeg * rad) * Math.cos(gammaDeg * rad)) / rad;
}

// Himmelsrichtung der Kamera-Achse (0 = Nord, 90 = Ost); α muss auf Nord bezogen sein (deviceorientationabsolute).
export function cameraAzimuthDeg(alphaDeg, betaDeg, gammaDeg) {
  const rad = Math.PI / 180;
  const a = alphaDeg * rad, b = betaDeg * rad, g = gammaDeg * rad;
  const east = -(Math.cos(a) * Math.sin(g) + Math.sin(a) * Math.sin(b) * Math.cos(g));
  const north = -(Math.sin(a) * Math.sin(g) - Math.cos(a) * Math.sin(b) * Math.cos(g));
  return (Math.atan2(east, north) / rad + 360) % 360;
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
      <div data-status="compass"></div>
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
  let azimuth = null; // bleibt null, wenn das Gerät keinen Kompass hat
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
  const onAbsolute = (e) => {
    if (e.alpha === null) return;
    azimuth = cameraAzimuthDeg(e.alpha, e.beta, e.gamma);
    overlay.querySelector('[data-status=compass]').textContent = `Richtung ${Math.round(azimuth)}°`;
  };
  window.addEventListener('deviceorientationabsolute', onAbsolute);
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
    window.removeEventListener('deviceorientationabsolute', onAbsolute);
    stream?.getTracks().forEach((t) => t.stop());
    overlay.remove();
  };
  overlay.querySelector('[data-action=cancel]').addEventListener('click', close);
  takeButton.addEventListener('click', () => {
    onTake(Math.round(angle), azimuth === null ? null : Math.round(azimuth) % 360);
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
