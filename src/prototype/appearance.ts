// Colours, sizes and text labels of the 3D prototype.
import { CanvasTexture, Sprite, SpriteMaterial, SRGBColorSpace } from 'three';
import type { ViewNode } from './viewData';

/** Start and end use the Okabe & Ito colours of the 2D view; copies of split hubs get a third one. */
export const COLOURS = {
  start: '#0072b2',
  end: '#e69f00',
  other: '#8c8c8c',
  copy: '#cc79a7',
  reaction: '#555555',
  link: '#8c8c8c',
  highlightedLink: '#333333',
  particle: '#d55e00',
  background: '#f7f7f7',
};

/** Opacity of nodes, links and labels outside the highlighted neighbourhood. */
export const FADED = 0.08;

/** Sphere volume (3d-force-graph `nodeVal`); the radius grows with its cube root. */
export function nodeSize(node: ViewNode): number {
  if (node.role === 'start' || node.role === 'end') return node.kind === 'copy' ? 1.5 : 8;
  return { species: 3, copy: 1, reaction: 0.4 }[node.kind];
}

export function nodeColour(node: ViewNode, highlighted: boolean): string {
  const base = node.kind === 'reaction' ? COLOURS.reaction
    : node.role === 'start' ? COLOURS.start
      : node.role === 'end' ? COLOURS.end
        : node.kind === 'copy' ? COLOURS.copy : COLOURS.other;
  return highlighted ? base : withAlpha(base, FADED);
}

export function withAlpha(hex: string, alpha: number): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/** Label height in graph units, for labels that shrink with distance like the spheres. */
function worldHeight(node: ViewNode): number {
  if (node.kind === 'reaction') return 2.5;
  if (node.kind === 'copy') return 3;
  return 4.5;
}

/**
 * Height of labels that keep their size on screen. three.js multiplies such a sprite's scale by
 * its distance, and with the default 40° field of view a scale of s covers s / (2 tan 20°) = 1.37 s
 * of the window height: 0.02 is about 27 px in a 1000 px high window (text about 14 px high).
 */
const SCREEN_HEIGHT = 0.02;

/** Switches a label between a fixed size on screen and a size in graph units (shrinking with distance). */
export function setFixedSize(sprite: Sprite, fixed: boolean): void {
  if (sprite.material.sizeAttenuation === !fixed) return;
  sprite.material.sizeAttenuation = !fixed;
  sprite.material.needsUpdate = true; // three.js compiles size attenuation into the shader
  setHeight(sprite, fixed ? SCREEN_HEIGHT : (sprite.userData.worldHeight as number));
}

function setHeight(sprite: Sprite, height: number): void {
  sprite.scale.set(height * (sprite.userData.aspect as number), height, 1);
}

/** A camera-facing text label whose bottom edge sits just above a node of the given sphere radius. */
export function labelSprite(node: ViewNode, radius: number): Sprite {
  const bold = node.kind !== 'reaction' && node.role !== 'other';
  const font = `${bold ? 'bold ' : ''}48px system-ui, sans-serif`;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('no canvas 2D context for labels');
  context.font = font;
  canvas.width = Math.ceil(context.measureText(node.label).width) + 8;
  canvas.height = 64;
  context.font = font; // resizing the canvas resets the context
  context.fillStyle = node.kind === 'reaction' ? '#444444' : '#1a1a1a';
  context.textBaseline = 'middle';
  context.fillText(node.label, 4, 32);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  const sprite = new Sprite(new SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.userData = { aspect: canvas.width / canvas.height, worldHeight: worldHeight(node) };
  setHeight(sprite, worldHeight(node)); // a new SpriteMaterial shrinks with distance
  sprite.center.set(0.5, 0); // anchor the bottom edge, so the label grows upwards from the node
  sprite.position.y = radius * 1.1;
  return sprite;
}
