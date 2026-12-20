import * as THREE from 'three';

/**
 * Coin face symbols, drawn as flat shapes in a ~[-0.5, 0.5] box and then
 * extruded into raised 3D relief. No fonts or images needed.
 */

export type CoinSymbol = 'dollar' | 'euro' | 'yen' | 'pound' | 'chart' | 'fish' | 'sparkle' | 'nemo';

const deg = (d: number) => (d * Math.PI) / 180;

/** A straight stroke from (x1, y1) to (x2, y2) with thickness t. */
function bar(x1: number, y1: number, x2: number, y2: number, t: number) {
  const len = Math.hypot(x2 - x1, y2 - y1);
  const nx = (-(y2 - y1) / len) * (t / 2);
  const ny = ((x2 - x1) / len) * (t / 2);
  const s = new THREE.Shape();
  s.moveTo(x1 + nx, y1 + ny);
  s.lineTo(x2 + nx, y2 + ny);
  s.lineTo(x2 - nx, y2 - ny);
  s.lineTo(x1 - nx, y1 - ny);
  s.closePath();
  return s;
}

/** A curved stroke: the band between two radii, from angle a0 to a1. */
function arcBand(cx: number, cy: number, rOuter: number, rInner: number, a0: number, a1: number) {
  const clockwise = a1 < a0;
  const s = new THREE.Shape();
  s.absarc(cx, cy, rOuter, a0, a1, clockwise);
  s.absarc(cx, cy, rInner, a1, a0, !clockwise);
  s.closePath();
  return s;
}

/** A four-point sparkle star. */
export function star(cx: number, cy: number, r: number, pinch = 0.16) {
  const k = r * pinch;
  const s = new THREE.Shape();
  s.moveTo(cx, cy + r);
  s.quadraticCurveTo(cx + k, cy + k, cx + r, cy);
  s.quadraticCurveTo(cx + k, cy - k, cx, cy - r);
  s.quadraticCurveTo(cx - k, cy - k, cx - r, cy);
  s.quadraticCurveTo(cx - k, cy + k, cx, cy + r);
  return s;
}

function arrowHead(x: number, y: number, dx: number, dy: number, size: number) {
  const len = Math.hypot(dx, dy);
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;
  const s = new THREE.Shape();
  s.moveTo(x + ux * size, y + uy * size);
  s.lineTo(x - ux * size * 0.6 + px * size, y - uy * size * 0.6 + py * size);
  s.lineTo(x - ux * size * 0.6 - px * size, y - uy * size * 0.6 - py * size);
  s.closePath();
  return s;
}

function shapesFor(symbol: CoinSymbol): THREE.Shape[] {
  switch (symbol) {
    case 'dollar':
      return [
        arcBand(0, 0.15, 0.2, 0.11, deg(25), deg(270)),
        arcBand(0, -0.15, 0.2, 0.11, deg(90), deg(-155)),
        bar(0, 0.48, 0, -0.48, 0.065),
      ];
    case 'euro':
      return [
        arcBand(0.06, 0, 0.4, 0.3, deg(40), deg(320)),
        bar(-0.42, 0.08, 0.16, 0.08, 0.08),
        bar(-0.42, -0.09, 0.16, -0.09, 0.08),
      ];
    case 'yen':
      return [
        bar(-0.3, 0.42, 0, 0.04, 0.1),
        bar(0.3, 0.42, 0, 0.04, 0.1),
        bar(0, 0.08, 0, -0.42, 0.1),
        bar(-0.22, -0.05, 0.22, -0.05, 0.07),
        bar(-0.22, -0.21, 0.22, -0.21, 0.07),
      ];
    case 'pound':
      return [
        arcBand(0.03, 0.17, 0.23, 0.14, 0, Math.PI),
        bar(-0.155, 0.17, -0.155, -0.33, 0.09),
        bar(-0.155, -0.33, -0.3, -0.38, 0.09),
        bar(-0.33, -0.02, 0.12, -0.02, 0.08),
        bar(-0.3, -0.38, 0.33, -0.38, 0.09),
      ];
    case 'chart':
      return [
        bar(-0.3, -0.42, -0.3, -0.18, 0.13),
        bar(-0.1, -0.42, -0.1, -0.06, 0.13),
        bar(0.1, -0.42, 0.1, 0.04, 0.13),
        bar(0.3, -0.42, 0.3, 0.12, 0.13),
        bar(-0.4, 0.02, -0.12, 0.22, 0.07),
        bar(-0.12, 0.22, 0.06, 0.12, 0.07),
        bar(0.06, 0.12, 0.3, 0.36, 0.07),
        arrowHead(0.32, 0.38, 0.65, 0.76, 0.1),
      ];
    case 'fish': {
      const s = new THREE.Shape();
      s.moveTo(-0.4, 0);
      s.quadraticCurveTo(-0.05, 0.32, 0.2, 0.04);
      s.lineTo(0.44, 0.24);
      s.lineTo(0.35, 0);
      s.lineTo(0.44, -0.24);
      s.lineTo(0.2, -0.04);
      s.quadraticCurveTo(-0.05, -0.32, -0.4, 0);
      const eye = new THREE.Path();
      eye.absarc(-0.2, 0.04, 0.04, 0, Math.PI * 2, true);
      s.holes.push(eye);
      return [s, bar(-0.02, 0.18, 0.06, 0.32, 0.05)];
    }
    case 'sparkle':
      return [star(-0.05, -0.05, 0.42), star(0.3, 0.3, 0.14)];
    case 'nemo':
      return [
        bar(-0.26, -0.36, -0.26, 0.36, 0.13),
        bar(-0.26, 0.36, 0.26, -0.36, 0.13),
        bar(0.26, -0.36, 0.26, 0.36, 0.13),
      ];
  }
}

const cache = new Map<CoinSymbol, THREE.ExtrudeGeometry>();

/** Raised 3D relief geometry for a coin symbol (cached, shared by all coins). */
export function symbolGeometry(symbol: CoinSymbol) {
  let geo = cache.get(symbol);
  if (!geo) {
    geo = new THREE.ExtrudeGeometry(shapesFor(symbol), {
      depth: 0.04,
      bevelEnabled: true,
      bevelThickness: 0.02,
      bevelSize: 0.012,
      bevelSegments: 2,
      curveSegments: 20,
    });
    cache.set(symbol, geo);
  }
  return geo;
}
