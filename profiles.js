// Profil-Formular: Waffe + Munition + Optik. Felder werden direkt auf das Profilobjekt geschrieben.

export const CLICK_OPTIONS = [
  ['mrad|0.1', '0,1 mrad (1 cm/100 m)'],
  ['mrad|0.05', '0,05 mrad (0,5 cm/100 m)'],
  ['mrad|0.2', '0,2 mrad (2 cm/100 m)'],
  ['moa|0.25', '1/4 MOA'],
  ['moa|0.125', '1/8 MOA'],
  ['moa|0.5', '1/2 MOA'],
];

const SECTIONS = [
  ['Waffe', [
    { key: 'name', label: 'Profilname', type: 'text' },
    { key: 'caliber', label: 'Kaliber', type: 'text' },
    { key: 'sightHeightCm', label: 'Visierhöhe', unit: 'cm', step: 0.1 },
    { key: 'zeroRangeM', label: 'Einschussentfernung', unit: 'm', step: 1 },
    { key: 'twistMm', label: 'Dralllänge', unit: 'mm', step: 1 },
    { key: 'twistRight', label: 'Rechtsdrall', type: 'check' },
  ]],
  ['Geschoss', [
    { key: 'weightG', label: 'Gewicht', unit: 'g', step: 0.01 },
    { key: 'diameterMm', label: 'Durchmesser', unit: 'mm', step: 0.01 },
    { key: 'lengthMm', label: 'Länge', unit: 'mm', step: 0.1 },
    { key: 'bc', label: 'BC', unit: 'lb/in²', step: 0.001 },
    { key: 'dragModel', label: 'Dragmodell', type: 'select', options: [['G1', 'G1'], ['G7', 'G7']] },
  ]],
  ['Mündungsgeschwindigkeit', [
    { key: 'v0', label: 'V0', unit: 'm/s', step: 1 },
    { key: 'v0TempC', label: 'gemessen bei', unit: '°C', step: 1 },
    { key: 'powderSens', label: 'Temperatur-Sensitivität', unit: 'm/s pro °C', step: 0.1 },
  ]],
  ['Einschussbedingungen', [
    { key: 'zeroTempC', label: 'Temperatur', unit: '°C', step: 1 },
    { key: 'zeroPressureHpa', label: 'Luftdruck (Station)', unit: 'hPa', step: 1 },
  ]],
  ['Optik', [
    { key: 'click', label: 'Klickwert', type: 'select', options: CLICK_OPTIONS },
    { key: 'reticleUnit', label: 'Absehen-Einheit', type: 'select', options: [['mrad', 'mrad'], ['moa', 'MOA']] },
    { key: 'focalPlane', label: 'Absehen in', type: 'select', options: [['FFP', '1. Bildebene'], ['SFP', '2. Bildebene']] },
    { key: 'reticleMag', label: 'Teilung stimmt bei (nur 2. BE)', unit: 'fach', step: 1 },
  ]],
  ['Jagd', [
    { key: 'minEnergyJ', label: 'Mindestenergie (0 = aus)', unit: 'J', step: 100 },
  ]],
];

export function newProfile() {
  return {
    id: crypto.randomUUID(),
    name: 'Beispiel .308 – bitte anpassen',
    caliber: '.308 Win',
    sightHeightCm: 4.5, zeroRangeM: 100, twistMm: 279, twistRight: true,
    weightG: 10.9, diameterMm: 7.82, lengthMm: 31.2, bc: 0.223, dragModel: 'G7',
    v0: 790, v0TempC: 15, powderSens: 0,
    zeroTempC: 15, zeroPressureHpa: 1013,
    clickUnit: 'mrad', clickValue: 0.1, reticleUnit: 'mrad',
    focalPlane: 'FFP', reticleMag: 10,
    minEnergyJ: 0,
  };
}

function fieldHtml(f) {
  const id = `p-${f.key}`;
  if (f.type === 'check') return `<label class="check"><input id="${id}" type="checkbox"> ${f.label}</label>`;
  const unit = f.unit ? ` <span>${f.unit}</span>` : '';
  if (f.type === 'select') {
    const opts = f.options.map(([v, t]) => `<option value="${v}">${t}</option>`).join('');
    return `<label>${f.label}${unit}<select id="${id}">${opts}</select></label>`;
  }
  const input = f.type === 'text'
    ? `<input id="${id}" type="text">`
    : `<input id="${id}" type="number" inputmode="decimal" step="${f.step}">`;
  return `<label>${f.label}${unit}${input}</label>`;
}

export function renderProfileForm(form, profile, onChange) {
  form.innerHTML = SECTIONS.map(([legend, fields]) =>
    `<fieldset><legend>${legend}</legend><div class="grid">${fields.map(fieldHtml).join('')}</div></fieldset>`,
  ).join('');

  for (const [, fields] of SECTIONS) {
    for (const f of fields) {
      const el = form.querySelector(`#p-${f.key}`);
      if (f.key === 'click') el.value = `${profile.clickUnit}|${profile.clickValue}`;
      else if (f.type === 'check') el.checked = profile[f.key];
      else el.value = profile[f.key];

      el.addEventListener('input', () => {
        if (f.key === 'click') {
          const [unit, value] = el.value.split('|');
          profile.clickUnit = unit;
          profile.clickValue = Number(value);
        } else if (f.type === 'check') profile[f.key] = el.checked;
        else if (f.type === 'text' || f.type === 'select') profile[f.key] = el.value;
        else if (el.value !== '') profile[f.key] = Number(el.value);
        onChange();
      });
    }
  }
}
