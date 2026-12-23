// Pan by dragging; zoom around the cursor with the mouse wheel or a trackpad pinch.
// The transform is applied to one <g>, so screen = drawing * scale + (x, y), in px.

export interface PanZoom {
  /** Scale and centre the whole drawing in the visible area. */
  fit(): void;
}

const MAX_SCALE = 8;
/** Zooming out stops at this fraction of the scale at which the whole drawing fits. */
const MIN_SCALE_OF_FIT = 0.5;
/** Zoom rate per px of wheel movement: one mouse-wheel notch (~100 px) zooms by ~18 %. */
const ZOOM_PER_PX = 0.002;
/** A trackpad pinch sends small wheel deltas with ctrlKey set; this makes it as fast as the wheel. */
const PINCH_BOOST = 10;
/** Wheel deltas reported in lines (Firefox) are converted to px with this line height. */
const LINE_HEIGHT_PX = 16;
/** Empty space kept around the drawing by fit(), as a fraction of the visible area. */
const FIT_MARGIN = 0.03;

export function enablePanZoom(svg: SVGSVGElement, viewport: SVGGElement, drawing: { width: number; height: number }): PanZoom {
  let scale = 1;
  let x = 0;
  let y = 0;
  let minScale = 0; // set by fit()
  const apply = () => viewport.setAttribute('transform', `translate(${x} ${y}) scale(${scale})`);
  const clamp = (value: number) => Math.min(MAX_SCALE, Math.max(minScale, value));

  svg.addEventListener('wheel', (event) => {
    event.preventDefault();
    const pixels = event.deltaY * (event.deltaMode === WheelEvent.DOM_DELTA_LINE ? LINE_HEIGHT_PX : 1);
    const next = clamp(scale * Math.exp(-pixels * ZOOM_PER_PX * (event.ctrlKey ? PINCH_BOOST : 1)));
    const area = svg.getBoundingClientRect();
    const cursorX = event.clientX - area.left;
    const cursorY = event.clientY - area.top;
    // Keep the drawing point under the cursor fixed.
    x = cursorX - (cursorX - x) * (next / scale);
    y = cursorY - (cursorY - y) * (next / scale);
    scale = next;
    apply();
  }, { passive: false });

  svg.addEventListener('pointerdown', (start) => {
    let lastX = start.clientX;
    let lastY = start.clientY;
    const move = (event: PointerEvent) => {
      x += event.clientX - lastX;
      y += event.clientY - lastY;
      lastX = event.clientX;
      lastY = event.clientY;
      apply();
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', () => window.removeEventListener('pointermove', move), { once: true });
  });

  const fit = () => {
    const area = svg.getBoundingClientRect();
    const fitted = (1 - 2 * FIT_MARGIN) * Math.min(area.width / drawing.width, area.height / drawing.height);
    minScale = fitted * MIN_SCALE_OF_FIT;
    scale = Math.min(MAX_SCALE, fitted);
    x = (area.width - drawing.width * scale) / 2;
    y = (area.height - drawing.height * scale) / 2;
    apply();
  };
  return { fit };
}
