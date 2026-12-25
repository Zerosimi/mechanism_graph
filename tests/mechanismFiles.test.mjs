// Choosing the mechanism by stem (scripts/mechanismFiles.mjs). Plain JavaScript like the script it
// tests, which runs in Node outside the app.
import { mkdtempSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { findMechanism, listStems, mechanismModule } from '../scripts/mechanismFiles.mjs';

// a: complete; b: no .desc.csv; c: no .eqn; d: no .spc.
const dir = mkdtempSync(join(tmpdir(), 'kpp-mechanism-files-'));
for (const file of ['a.spc', 'a.eqn', 'a.desc.csv', 'b.spc', 'b.eqn', 'c.spc', 'd.eqn']) writeFileSync(join(dir, file), '');
afterAll(() => rmSync(dir, { recursive: true }));

describe('findMechanism', () => {
  it('finds a bare stem in mechanisms/', () => {
    expect(findMechanism('moguntia')).toEqual({
      name: 'moguntia',
      spc: resolve('mechanisms/moguntia.spc'),
      eqn: resolve('mechanisms/moguntia.eqn'),
      desc: resolve('mechanisms/moguntia.desc.csv'),
    });
  });

  it('takes a stem with a slash as a path and allows a missing .desc.csv', () => {
    const real = realpathSync(dir);
    expect(findMechanism(`${dir}/b`)).toEqual({ name: 'b', spc: join(real, 'b.spc'), eqn: join(real, 'b.eqn'), desc: null });
    expect(findMechanism('a', dir).desc).toBe(join(real, 'a.desc.csv'));
    expect(findMechanism('mechanisms/moguntia', dir).spc).toBe(resolve('mechanisms/moguntia.spc'));
  });

  it('returns real paths through a symlinked folder', () => {
    symlinkSync(dir, join(dir, 'link'));
    expect(findMechanism(`${dir}/link/a`).spc).toBe(join(realpathSync(dir), 'a.spc'));
  });

  it('stops without a stem and lists the mechanisms there are', () => {
    expect(() => findMechanism(undefined, dir)).toThrow(/^usage: .*\n[^]*mechanisms in .*: a, b$/);
    expect(() => findMechanism('')).toThrow(/mechanisms in mechanisms\/: moguntia$/);
  });

  it('names each required file that is missing', () => {
    expect(() => findMechanism('c', dir)).toThrow(`no mechanism 'c': ${join(dir, 'c.eqn')} not found\nusage:`);
    expect(() => findMechanism('d', dir)).toThrow(`no mechanism 'd': ${join(dir, 'd.spc')} not found\n`);
    expect(() => findMechanism('e', dir)).toThrow(`no mechanism 'e': ${join(dir, 'e.spc')} and ${join(dir, 'e.eqn')} not found\n`);
  });
});

describe('listStems', () => {
  it('lists stems with both a .spc and an .eqn file', () => {
    expect(listStems(dir)).toEqual(['a', 'b']);
    expect(listStems(join(dir, 'missing'))).toEqual([]);
  });
});

describe('mechanismModule', () => {
  it('exports the texts unchanged, and null without a .desc.csv', async () => {
    const awkward = 'a `${b}` \\ "c" \'d\'\n</script>\u2028';
    const source = mechanismModule('m', awkward, 'eqn', null);
    const module = await import(`data:text/javascript,${encodeURIComponent(source)}`);
    expect({ ...module }).toEqual({ name: 'm', spcText: awkward, eqnText: 'eqn', descText: null });
  });
});
