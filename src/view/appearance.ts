// Colours, sizes and text labels of the graph view.
import { CanvasTexture, Mesh, MeshLambertMaterial, OctahedronGeometry, Sprite, SpriteMaterial, SRGBColorSpace } from 'three';
import type { ViewNode } from './viewData';

/**
 * Blue for start and crimson for end species, amber for copies of split hubs, and two colours for
 * the edges: vermillion for loss (species → reaction) and teal for production (reaction →
 * species). Other species are dark grey, so that species carry the weight, and reactions light
 * grey. Every pair that must be told apart (the node colours among each other, the two edge
 * colours, an edge against a node colour) keeps an OKLab ΔE ≥ 8 under simulated deuteranopia,
 * protanopia and tritanopia (Machado et al. 2009).
 * The colour key in index.html reads these values as CSS variables (see setKeyColours).
 */
export const COLOURS = {
  start: '#2166ac',
  end: '#b2182b',
  other: '#5f5f5f',
  copy: '#e6a817',
  reaction: '#a8a8a8',
  loss: '#d55e00',
  production: '#009988',
  background: '#f7f7f7',
};

/** Publishes COLOURS as CSS variables (`--colour-start`, …) on the page, for the colour key. */
export function setKeyColours(root: HTMLElement): void {
  for (const [name, hex] of Object.entries(COLOURS)) root.style.setProperty(`--colour-${name}`, hex);
}

/** Opacity of nodes, links and labels outside the highlighted neighbourhood. */
export const FADED = 0.08;

/**
 * Sphere volume (3d-force-graph `nodeVal`); the radius grows with its cube root. Photolysis
 * diamonds are larger than other reactions, so that their shape shows.
 */
export function nodeSize(node: ViewNode): number {
  if (node.role === 'start' || node.role === 'end') return node.kind === 'copy' ? 1.5 : 8;
  if (node.photolysis) return 1.2;
  return { species: 3, copy: 1, reaction: 0.4 }[node.kind];
}

export function nodeColour(node: ViewNode, highlighted: boolean): string {
  const base = baseColour(node);
  return highlighted ? base : withAlpha(base, FADED);
}

function baseColour(node: ViewNode): string {
  return node.kind === 'reaction' ? COLOURS.reaction
    : node.role === 'start' ? COLOURS.start
      : node.role === 'end' ? COLOURS.end
        : node.kind === 'copy' ? COLOURS.copy : COLOURS.other;
}

export type Diamond = Mesh<OctahedronGeometry, MeshLambertMaterial>;

/** The node of a photolysis reaction: an octahedron, which looks like a diamond from every side. */
export function diamondMesh(radius: number): Diamond {
  return new Mesh(new OctahedronGeometry(radius), new MeshLambertMaterial());
}

/**
 * Colours a diamond as nodeColour colours a sphere. three-forcegraph leaves custom objects alone,
 * so this runs on every restyle. Like the library's spheres, it is transparent only when faded.
 */
export function styleDiamond(diamond: Diamond, node: ViewNode, highlighted: boolean): void {
  const material = diamond.material;
  material.color.set(baseColour(node));
  material.opacity = highlighted ? 1 : FADED;
  if (material.transparent === highlighted) {
    material.transparent = !highlighted;
    material.needsUpdate = true;
  }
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
  fitHeight(sprite);
}

function fitHeight(sprite: Sprite): void {
  const { worldHeight: world, screenHeight: screen } = sprite.userData as { worldHeight: number; screenHeight: number };
  const height = sprite.material.sizeAttenuation ? world : screen;
  sprite.scale.set(height * (sprite.userData.aspect as number), height, 1);
}

/** An empty camera-facing label whose bottom edge sits just above a node of the given sphere radius. */
export function labelSprite(node: ViewNode, radius: number): Sprite {
  const sprite = new Sprite(new SpriteMaterial({ transparent: true, depthWrite: false }));
  const reaction = node.kind === 'reaction';
  sprite.userData = {
    aspect: 1, worldHeight: worldHeight(node), screenHeight: SCREEN_HEIGHT * (reaction ? 0.7 : 1), colour: reaction ? '#444444' : '#1a1a1a',
  };
  sprite.center.set(0.5, 0); // anchor the bottom edge, so the label grows upwards from the node
  sprite.position.y = radius * 1.1;
  return sprite;
}

/** Draws the text into a label; does nothing if text and weight are unchanged. */
export function setLabelText(sprite: Sprite, text: string, bold: boolean): void {
  if (sprite.userData.text === text && sprite.userData.bold === bold) return;
  const font = `${bold ? 'bold ' : ''}48px system-ui, sans-serif`;
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('2d');
  if (!context) throw new Error('no canvas 2D context for labels');
  context.font = font;
  canvas.width = Math.ceil(context.measureText(text).width) + 8;
  canvas.height = 64;
  context.font = font; // resizing the canvas resets the context
  context.fillStyle = sprite.userData.colour as string;
  context.textBaseline = 'middle';
  context.fillText(text, 4, 32);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  sprite.material.map?.dispose();
  sprite.material.map = texture;
  sprite.material.needsUpdate = true;
  Object.assign(sprite.userData, { aspect: canvas.width / canvas.height, text, bold });
  fitHeight(sprite);
}
