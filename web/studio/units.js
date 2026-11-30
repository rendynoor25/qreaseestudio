const unitFactors = { m: 1, cm: 100, mm: 1000 };

let displayUnit = 'm';
try {
  const saved = localStorage.getItem('qreasee-unit');
  if (saved && unitFactors[saved]) displayUnit = saved;
} catch { /* Storage may be disabled. */ }

export { unitFactors };

export function getDisplayUnit() {
  return displayUnit;
}

/** @param {string} next @returns {string} */
export function setDisplayUnit(next) {
  if (!unitFactors[next]) return displayUnit;
  displayUnit = next;
  (/** @type {any} */ (window)).displayUnit = next;
  try { localStorage.setItem('qreasee-unit', next); } catch { /* Storage may be disabled. */ }
  return displayUnit;
}

/** @param {number} value @returns {number} */
export const displayLength = value => Number((value * unitFactors[displayUnit])
  .toFixed(displayUnit === 'm' ? 3 : displayUnit === 'cm' ? 2 : 1));

/** @param {number} value @returns {string} */
export const lengthLabel = value => displayLength(value) + ' ' + displayUnit;

/** @param {string=} tool @returns {{primary?: number, secondary?: number, invalid?: boolean}|null} */
export function measurement(tool = state.tool) {
  const input = /** @type {HTMLInputElement|null} */ (document.getElementById('line-length'));
  const raw = input ? input.value.trim() : '';
  if (!raw) return null;
  if (tool === 'rotate') {
    const angle = Number(raw.replace(',', '.'));
    return Number.isFinite(angle) ? { primary: angle } : { invalid: true };
  }
  if (tool === 'scale') {
    const factor = Number(raw.replace(',', '.'));
    return Number.isFinite(factor) && factor > 0 ? { primary: factor } : { invalid: true };
  }
  const pair = tool === 'rectangle' || tool === 'arc';
  const parts = pair ? raw.split(/\s*[xX,;]\s*|\s+/).filter(Boolean) : [raw.replace(',', '.')];
  const first = Number(parts[0]), second = Number(parts[1]);
  if (!Number.isFinite(first) || first <= 0 ||
      (tool === 'rectangle' && (parts.length !== 2 || !Number.isFinite(second) || second <= 0)) ||
      (tool === 'arc' && (parts.length > 2 || (parts.length === 2 && (!Number.isFinite(second) ||
        second === 0 || Math.abs(second) > 360)))) ||
      (!pair && parts.length !== 1)) return { invalid: true };
  return {
    primary: first / unitFactors[displayUnit],
    secondary: tool === 'rectangle' ? second / unitFactors[displayUnit] :
      tool === 'arc' ? (parts.length === 2 ? second : 90) : undefined
  };
}

export function measurementError() {
  showStatus(state.tool === 'rotate' ? 'Masukkan sudut, misalnya 30 atau -45.' :
    state.tool === 'rectangle' ? 'Masukkan X × Y, misalnya 2 x 3.' :
    state.tool === 'arc' ? 'Masukkan radius atau radius, sudut (misalnya 2, 90).' :
    'Masukkan ukuran positif.');
}

export function updateLineLength() {
  const pending = state.linePending;
  if (!pending) return;
  const distance = pending.b ? Math.hypot(
    pending.b[0] - pending.a[0], pending.b[1] - pending.a[1], pending.b[2] - pending.a[2]) : 0;
  const preview = document.getElementById('measure-preview');
  if (preview) preview.textContent = distance >= .001 ? '~ ' + lengthLabel(distance) : '';
}
