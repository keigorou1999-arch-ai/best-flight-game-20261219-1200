// A printed chart of the Halde archipelago, drawn once from the terrain's own height grid:
// sea in grey-blue, land in paper tints by elevation, brown contours every 100 m, the strips,
// the drop zone and the survey gates. The dispatch board pins it up and draws each sortie's
// route over it.
import { DROP_ZONE, FIELDS, SURVEY_GATES, headingVector } from './places.js';

const LABEL = '"Avenir Next Condensed", "Arial Narrow", "Helvetica Neue", sans-serif';

/** Render the chart at `px` pixels square; returns the canvas and a world-to-chart mapper. */
export function renderChart(terrain, px) {
  const canvas = document.createElement('canvas');
  canvas.width = px;
  canvas.height = px;
  const g = canvas.getContext('2d');
  const n = terrain.cells;
  const half = terrain.size / 2;
  const toChart = (x, z) => ({ x: ((x + half) / terrain.size) * px, y: ((z + half) / terrain.size) * px });
  const image = g.createImageData(px, px);
  const sample = (u, v) => {
    const i = Math.min(n, Math.max(0, Math.round(u * n)));
    const j = Math.min(n, Math.max(0, Math.round(v * n)));
    return terrain.heights[j * (n + 1) + i];
  };
  for (let y = 0; y < px; y += 1) {
    for (let x = 0; x < px; x += 1) {
      const h = terrain.heightAt((x / px) * terrain.size - half, (y / px) * terrain.size - half);
      const k = (y * px + x) * 4;
      let r;
      let gg;
      let b;
      if (h < 0) {
        const d = Math.min(1, -h / 80);
        r = 178 - d * 30;
        gg = 196 - d * 26;
        b = 200 - d * 18;
      } else {
        const t = Math.min(1, h / 800);
        r = 236 - t * 52;
        gg = 228 - t * 62;
        b = 210 - t * 70;
      }
      const hR = terrain.heightAt(((x + 1) / px) * terrain.size - half, (y / px) * terrain.size - half);
      const shade = Math.max(-18, Math.min(18, (h - hR) * 0.35));
      const band = Math.floor(h / 100);
      const bandR = Math.floor(hR / 100);
      const hD = terrain.heightAt((x / px) * terrain.size - half, ((y + 1) / px) * terrain.size - half);
      const contour = h > 0 && (band !== bandR || band !== Math.floor(hD / 100));
      const coast = (h >= 0) !== (hR >= 0) || (h >= 0) !== (hD >= 0);
      if (coast) {
        r = 70;
        gg = 78;
        b = 84;
      } else if (contour) {
        r = 150;
        gg = 112;
        b = 80;
      }
      image.data[k] = r + (h > 0 ? shade : 0);
      image.data[k + 1] = gg + (h > 0 ? shade : 0);
      image.data[k + 2] = b + (h > 0 ? shade : 0);
      image.data[k + 3] = 255;
    }
  }
  g.putImageData(image, 0, 0);
  void sample;

  g.strokeStyle = 'rgba(60, 70, 80, 0.18)';
  g.lineWidth = 1;
  for (let i = 1; i < 7; i += 1) {
    const p = (px * i) / 7;
    g.beginPath();
    g.moveTo(p, 0);
    g.lineTo(p, px);
    g.moveTo(0, p);
    g.lineTo(px, p);
    g.stroke();
  }

  for (const f of FIELDS) {
    const d = headingVector(f.heading);
    const a = toChart(f.x - (d.x * f.length) / 2, f.z - (d.z * f.length) / 2);
    const b = toChart(f.x + (d.x * f.length) / 2, f.z + (d.z * f.length) / 2);
    g.strokeStyle = '#2a2620';
    g.lineWidth = 5;
    g.beginPath();
    g.moveTo(a.x, a.y);
    g.lineTo(b.x, b.y);
    g.stroke();
    // The label stands clear of the strip, past whichever end lies further east.
    const lx = Math.max(a.x, b.x) + 10;
    const ly = Math.min(a.y, b.y) - 4;
    g.font = `700 13px ${LABEL}`;
    g.fillStyle = '#2a2620';
    g.textAlign = 'left';
    g.textBaseline = 'middle';
    g.fillText(f.name.toUpperCase(), lx, ly - 7);
    g.font = `600 11px ${LABEL}`;
    g.fillStyle = '#6b6255';
    g.fillText(`${f.length} m strip · ${Math.round(f.elev * 3.28)} ft · rwy ${String(Math.round(f.heading / 10)).padStart(2, '0')}`, lx, ly + 8);
  }
  const dz = toChart(DROP_ZONE.x, DROP_ZONE.z);
  g.strokeStyle = '#c4502a';
  g.lineWidth = 2;
  for (const r of [4, 9]) {
    g.beginPath();
    g.arc(dz.x, dz.y, r, 0, Math.PI * 2);
    g.stroke();
  }
  g.font = `700 13px ${LABEL}`;
  g.fillStyle = '#2a2620';
  g.fillText('MOSSHAMN HUT', dz.x + 14, dz.y);
  g.fillStyle = '#c4502a';
  for (const s of SURVEY_GATES) {
    const p = toChart(s.x, s.z);
    g.beginPath();
    g.arc(p.x, p.y, 3, 0, Math.PI * 2);
    g.fill();
  }
  const fj = toChart(-3300, -1150);
  g.font = `italic 600 14px ${LABEL}`;
  g.fillStyle = '#41606e';
  g.fillText('Ravn Fjord', fj.x - 30, fj.y + 26);
  const bay = toChart(-5600, 4200);
  g.fillText('Halde Bay', bay.x, bay.y);

  g.save();
  g.translate(px - 34, 40);
  g.strokeStyle = '#2a2620';
  g.fillStyle = '#2a2620';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(0, -20);
  g.lineTo(7, 10);
  g.lineTo(0, 4);
  g.lineTo(-7, 10);
  g.closePath();
  g.fill();
  g.font = `700 13px ${LABEL}`;
  g.textAlign = 'center';
  g.fillText('N', 0, -30);
  g.restore();
  const km = (1000 / terrain.size) * px;
  g.fillStyle = '#2a2620';
  g.fillRect(20, px - 24, km * 2, 4);
  g.fillStyle = '#ece3cf';
  g.fillRect(20 + km, px - 23, km, 2);
  g.font = `600 11px ${LABEL}`;
  g.textAlign = 'left';
  g.fillStyle = '#2a2620';
  g.fillText('0', 18, px - 32);
  g.fillText('2 km', 18 + km * 2 - 10, px - 32);
  return { canvas, toChart };
}
