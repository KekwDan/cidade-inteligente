import { CAMERA_PRESETS } from '../config.js';

export function createControlsUI({ onSelectPreset, onToggleTheme, onTriggerFlood, initialMode = 'day' }) {
  const container = document.querySelector('#ui-panel');
  if (!container) {
    return { setActivePreset: () => {}, setTheme: () => {}, setFloodActive: () => {} };
  }

  const sectorKeys = Object.keys(CAMERA_PRESETS);
  const buttons = new Map();

  const sectorGroup = container.querySelector('.ui-sectors');
  for (const key of sectorKeys) {
    const preset = CAMERA_PRESETS[key];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ui-btn';
    btn.textContent = preset.label;
    btn.dataset.preset = key;
    btn.addEventListener('click', () => {
      setActivePreset(key);
      onSelectPreset(key);
    });
    sectorGroup.appendChild(btn);
    buttons.set(key, btn);
  }

  const themeBtn = container.querySelector('#theme-toggle');
  let mode = initialMode;

  function setActivePreset(activeKey) {
    for (const [key, btn] of buttons.entries()) {
      btn.classList.toggle('is-active', key === activeKey);
    }
  }

  function setTheme(nextMode) {
    mode = nextMode;
    const isNight = mode === 'night';
    themeBtn.textContent = isNight ? 'Noite Futurística' : 'Iluminação Diurna';
    themeBtn.classList.toggle('is-night', isNight);
    themeBtn.setAttribute('aria-pressed', String(isNight));
  }

  themeBtn.addEventListener('click', () => {
    const next = mode === 'day' ? 'night' : 'day';
    setTheme(next);
    onToggleTheme(next);
  });

  // Onda de inundação: dispara o ciclo surge -> alagamento -> drenagem.
  const floodBtn = document.createElement('button');
  floodBtn.type = 'button';
  floodBtn.id = 'flood-toggle';
  floodBtn.className = 'ui-btn ui-flood-btn';
  floodBtn.textContent = 'Onda de Inundação';
  container.appendChild(floodBtn);

  let floodActive = false;
  floodBtn.addEventListener('click', () => {
    if (floodActive) return;
    onTriggerFlood?.();
  });

  function setFloodActive(active) {
    if (active === floodActive) return;
    floodActive = active;
    floodBtn.classList.toggle('is-active', active);
    floodBtn.textContent = active ? 'Inundação em curso…' : 'Onda de Inundação';
  }

  setActivePreset('overview');
  setTheme(initialMode);

  return { setActivePreset, setTheme, setFloodActive };
}
