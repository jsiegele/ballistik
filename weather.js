// Wetter am Standort von Open-Meteo (frei, ohne Schlüssel). Wird nur auf Knopfdruck abgerufen.

const PERMISSION_DENIED = 1;

function locate(options) {
  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(resolve, reject, { maximumAge: 600000, ...options });
  });
}

// Zuerst die schnelle Ortung über WLAN und Mobilfunk. Findet sie nichts, etwa im Revier, noch einmal mit GPS.
async function currentPosition() {
  try {
    return await locate({ timeout: 20000 });
  } catch (error) {
    if (error.code === PERMISSION_DENIED) throw error;
    return locate({ timeout: 40000, enableHighAccuracy: true });
  }
}

export async function fetchWeather() {
  const { coords } = await currentPosition();
  // Zwei Nachkommastellen (~1 km) reichen dem Wettermodell; der genaue Standort bleibt am Gerät.
  const latitude = coords.latitude.toFixed(2), longitude = coords.longitude.toFixed(2);
  const url = `https://api.open-meteo.com/v1/forecast?latitude=${latitude}&longitude=${longitude}`
    + '&current=temperature_2m,relative_humidity_2m,surface_pressure,wind_speed_10m,wind_direction_10m,wind_gusts_10m&wind_speed_unit=ms';
  const response = await fetch(url, { signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`Wetterdienst antwortet mit ${response.status}`);
  const { current } = await response.json();
  return {
    time: Date.now(),
    latitudeDeg: Number(latitude),
    tempC: current.temperature_2m,
    humidity: current.relative_humidity_2m,
    pressureHpa: current.surface_pressure,
    windSpeed: current.wind_speed_10m,
    gustSpeed: current.wind_gusts_10m,
    windFromCompassDeg: current.wind_direction_10m,
  };
}

export function weatherErrorText(error) {
  if (error.code === PERMISSION_DENIED) return 'Standort nicht freigegeben. Werte bitte von Hand eintragen.';
  if (error.code === 2 || error.code === 3) return 'Standort nicht gefunden. Versuch es im Freien noch einmal oder trage die Werte von Hand ein.';
  return 'Wetterdienst nicht erreichbar. Werte bitte von Hand eintragen.';
}
