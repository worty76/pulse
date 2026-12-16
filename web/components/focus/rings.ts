/** Expanding and contracting SVG rings rendered in one fixed non-interactive overlay layer. */

export type RingOptions = {
  from: number;
  to: number;
  dur: number;
  delay?: number;
  w?: number;
  op?: number;
  halo?: boolean;
  color?: string;
  fade?: boolean;
  ease?: string;
};

const OUT3 = 'cubic-bezier(0.22, 1, 0.36, 1)';
let svgEl: SVGSVGElement | null = null;

function ensureSvg(): SVGSVGElement | null {
  if (typeof document === 'undefined') return null;
  if (!svgEl || !svgEl.isConnected) {
    svgEl = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svgEl.setAttribute('class', 'fy-rings');
    svgEl.setAttribute('aria-hidden', 'true');
    document.body.appendChild(svgEl);
  }
  return svgEl;
}

export function spawnRing(x: number, y: number, opts: RingOptions): void {
  const svg = ensureSvg();
  if (!svg || typeof Element === 'undefined' || !Element.prototype.animate) return;

  const ns = 'http://www.w3.org/2000/svg';
  const g = document.createElementNS(ns, 'g');
  g.setAttribute('transform', `translate(${x} ${y})`);
  svg.appendChild(g);

  const w = opts.w ?? 1.5;
  const op = opts.op ?? 1;
  const color = opts.color ?? 'var(--lime)';

  const mk = (strokeW: number, opacity: number): [SVGCircleElement, number] => {
    const c = document.createElementNS(ns, 'circle');
    c.setAttribute('r', '1');
    c.setAttribute('fill', 'none');
    c.setAttribute('stroke', color);
    c.setAttribute('stroke-width', String(strokeW));
    c.setAttribute('vector-effect', 'non-scaling-stroke');
    c.style.transformOrigin = '0 0';
    g.appendChild(c);
    return [c, opacity];
  };

  const layers: [SVGCircleElement, number][] = [mk(w, op)];
  if (opts.halo !== false) {
    layers.push(mk(w * 6, op * 0.12));
  }

  let finished = 0;
  for (const [circle, layerOp] of layers) {
    const anim = circle.animate(
      [
        { transform: `scale(${Math.max(opts.from, 0.001)})`, opacity: layerOp },
        { offset: 0.8, opacity: layerOp },
        { transform: `scale(${Math.max(opts.to, 0.001)})`, opacity: opts.fade === false ? layerOp : 0 },
      ],
      {
        duration: opts.dur,
        delay: opts.delay ?? 0,
        easing: opts.ease ?? OUT3,
        fill: 'both',
      },
    );
    anim.onfinish = () => {
      if (++finished === layers.length) g.remove();
    };
  }
}
