// Two repeatable, linear data tiles. Mipmaps average the fine relief away at atlas scale.
import * as THREE from 'three';

const tiles = {};
function tile(fibrous) {
  if (tiles[fibrous]) return tiles[fibrous];
  const n = fibrous ? 512 : 256, data = new Uint8ClampedArray(n * n * 4);
  let seed = 42;
  const table = Float32Array.from({ length: 65536 }, () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
  const hash = (x, y) => table[(x * 19373 + y * 6197) & 65535];
  const smooth = x => x * x * (3 - 2 * x);
  const mix = (a, b, t) => a + (b - a) * t;
  function noise(u, v, w, h) {
    const x = u * w, y = v * h, i = Math.floor(x), j = Math.floor(y);
    const a = smooth(x - i), b = smooth(y - j);
    const x0 = i & (w - 1), x1 = (i + 1) & (w - 1);
    const y0 = j & (h - 1), y1 = (j + 1) & (h - 1);
    return mix(mix(hash(x0,y0), hash(x1,y0), a), mix(hash(x0,y1), hash(x1,y1), a), b);
  }
  for (let i = 0; i < n * n; i++) {
    const u = (i % n) / n, v = Math.floor(i / n) / n;
    const cloud = .65 * noise(u,v,4,4) + .35 * noise(u,v,16,16);
    if (fibrous) {
      // U runs along the fascicles. Adjacent strands drift together within a bundle.
      const t = v + .024 * (cloud - .5) + .003 * noise(u,v,16,32);
      const strand = .65 * noise(u,t,8,256) + .35 * noise(u,t,32,512);
      const bundle = .65 * noise(u,t,4,64) + .35 * noise(u,t,2,16);
      data.set([255 * strand, 255 * bundle, 255 * cloud, 0], i * 4);
    } else {
      const grain = noise(u,v,128,128);
      // Distance to the two nearest jittered sites gives a soft dome and a narrow sulcus.
      const x = 16 * u + .35 * cloud, y = 16 * v + .2 * noise(u,v,32,32);
      let first = 9, second = 9, tone = 0;
      for (let a = Math.floor(x)-1; a <= Math.floor(x)+1; a++)
        for (let b = Math.floor(y)-1; b <= Math.floor(y)+1; b++) {
          const dx = a + .1 + .8 * hash(a&15,b&15) - x;
          const dy = b + .1 + .8 * hash((a&15)+16,b&15) - y;
          const d = dx*dx + dy*dy;
          if (d < first) { second = first; first = d; tone = hash(a&15,(b&15)+16); }
          else second = Math.min(second,d);
        }
      const dome = smooth(Math.min(1, (Math.sqrt(second)-Math.sqrt(first)) * 4));
      data.set([155 * dome + 100 * (1-first), 255 * tone, 255 * cloud, 255 * grain], i * 4);
    }
  }
  // Store the transverse slope explicitly. Differentiating subpixel fibers
  // in screen-space quads produces a checkerboard in the wet highlights.
  if (fibrous) {
    const ridge = i => .55*data[i] + .45*data[i+1];
    for (let i = 0; i < data.length; i += 4) {
      const above = (i + 4*n) % data.length, below = (i + data.length - 4*n) % data.length;
      data[i+3] = 128 + .86 * (ridge(above) - ridge(below));
    }
  }
  const t = new THREE.DataTexture(new Uint8Array(data.buffer), n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 4;
  t.needsUpdate = true;
  return tiles[fibrous] = t;
}

const surfaces = {
  muscle: 'MUSCLE', esophagus: 'MUSCLE', fascia: 'CORD', tendon: 'CORD',
  nerve: 'CORD', duct: 'CORD', ligament: 'CORD', artery: 'ARTERY', vein: 'VEIN',
  gland: 'GLAND', thyroid: 'GLAND', tonsil: 'GLAND', fat: 'GLAND', node: 'GLAND',
  ganglion: 'MUCOSA', lymph: 'CORD', cartilage: 'CARTILAGE', pigment: 'NOSE', skin: 'SKIN', mucosa: 'MUCOSA', tongue: 'MUCOSA',
};

export function surfaceFor(m, kind, geometry, opts) {
  const type = surfaces[kind];
  if (!type) return;
  m.defines['TISSUE_' + type] = 1;
  const fibers = ['MUSCLE','CORD','ARTERY','VEIN'].includes(type);
  const scale = { CARTILAGE: 2, NOSE: 6, GLAND: 5, SKIN: 10, MUCOSA: 9 }[type];
  // Preserve the authored tendon field. Supplement it at the other end of the
  // two baked bellies and at the U extrema of muscle sheets without weights.
  const ends = new THREE.Vector2(0,0);
  if (type === 'MUSCLE' && (opts.belly || opts.sheet)) {
    const uv = geometry.attributes.uv;
    let lo = Infinity, hi = -Infinity;
    for (let i = 0; i < uv.count; i++) {
      lo = Math.min(lo,uv.getX(i)); hi = Math.max(hi,uv.getX(i));
    }
    ends.set(lo, 1 / Math.max(.001, hi-lo));
    if (opts.sheet) m.defines.TISSUE_SHEET = 1;
  }
  return sh => {
    sh.uniforms.tissueTile = { value: tile(fibers) };
    sh.uniforms.tissueEnds = { value: ends };
    sh.vertexShader = 'varying vec3 tissueP, tissueN;\n' + sh.vertexShader.replace(
      '#include <begin_vertex>', `#include <begin_vertex>
      tissueP = ${fibers ? 'vec3(uv, 0.)' : 'position * '+scale+'.0'};
      tissueN = normal;`);
    sh.fragmentShader = `varying vec3 tissueP, tissueN;
      uniform sampler2D tissueTile;
      uniform vec2 tissueEnds;\n` + sh.fragmentShader
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + surface)
      .replace('#include <normal_fragment_maps>', relief)
      .replace('#include <clearcoat_normal_fragment_maps>', `#include <clearcoat_normal_fragment_maps>
        #ifdef USE_CLEARCOAT
          clearcoatNormal = normal;
        #endif`);
  };
}

const surface = `
float height;
#if defined(TISSUE_MUSCLE) || defined(TISSUE_CORD) || defined(TISSUE_ARTERY) || defined(TISSUE_VEIN)
  vec2 st = tissueP.xy;
  vec4 f = texture2D(tissueTile, st);
  #ifdef TISSUE_MUSCLE
    float tendon = 0.;
    #ifdef USE_COLOR
      // builders.js stores a linear multiplier from 1 to 2.35 in blue.
      tendon = saturate((vColor.b - 1.) / 1.35);
      diffuseColor.rgb /= vColor.rgb;
    #endif
    float u = (st.x - tissueEnds.x) * tissueEnds.y;
    if (tissueEnds.y > 0.) {
      #ifdef TISSUE_SHEET
        u = min(u,1.-u);
      #endif
      tendon = max(tendon, .87 * (1.-smoothstep(.015,.17,u)));
    }
    vec4 fine = texture2D(tissueTile, st * vec2(1.57,2.) + .37);
    float fiber = dot(f.rgb-.5,vec3(.83,.62,.58)) + .54*(fine.g-.5);
    float film = smoothstep(.64,.94,fine.g + .38*(f.b-.5));
    tendon = saturate(tendon * (1.12 + .65*fiber) + .095*film);
    diffuseColor.rgb *= max(.35,1. + fiber) * mix(vec3(1.,.72,.64), vec3(1.,1.24,1.19), f.b);
    vec3 silver = vec3(.76,.71,.64) * (.74 + .44*f.r);
    diffuseColor.rgb = mix(diffuseColor.rgb, silver, tendon*tendon);
    diffuseColor.rgb += vec3(.057,.039,.032)*film;
    roughnessFactor = .54 - .17*tendon - .15*film + .13*(f.b-.5);
    height = st.y;
  #elif defined(TISSUE_CORD)
    float cord = sin(37.6991*st.y + 2.1*f.b) * (1.-smoothstep(.035,.14,fwidth(st.y)));
    diffuseColor.rgb *= .74 + .32*f.g + .20*f.r + .10*cord;
    height = .000065*f.g + .000045*f.r + .00009*cord;
    roughnessFactor += .13*(f.g-.5);
  #else
    float wall = .7*f.b + .3*f.g;
    diffuseColor.rgb *= .71 + .58*wall;
    height = .00011*wall;
    #ifdef TISSUE_VEIN
      float fold = sin(12.56637*st.y + 1.6*f.b);
      height += .00085*fold;
      diffuseColor.rgb *= .94 + .18*fold;
    #endif
    roughnessFactor += .15*(wall-.5);
  #endif
#else
  vec3 w = tissueN*tissueN;
  w *= w; w *= w; w /= max(dot(w,vec3(1.)),.00001);
  vec4 f = texture2D(tissueTile,tissueP.yz)*w.x + texture2D(tissueTile,tissueP.zx)*w.y
         + texture2D(tissueTile,tissueP.xy)*w.z;
  roughnessFactor += .16*(f.b-.5) + .10*(f.a-.5);
  #ifdef TISSUE_CARTILAGE
    diffuseColor.rgb *= mix(vec3(.72,.81,.88), vec3(1.18,1.12,1.06), f.b);
    height = .00028*f.b + .00005*f.a;
  #elif defined(TISSUE_NOSE)
    diffuseColor.rgb *= .35 + .57*f.r + .36*f.g + .23*f.b;
    height = .00125*f.r + .00018*f.a;
    roughnessFactor += .14*(.7-f.r);
  #elif defined(TISSUE_GLAND)
    diffuseColor.rgb *= (.46 + .45*f.r + .36*f.g) * vec3(1.,.7+.58*f.b,.65+.7*f.b);
    height = .00072*f.r + .00041*f.a;
  #else
    diffuseColor.rgb *= .65 + .48*f.b + .18*f.a + .10*f.r;
    height = .00013*f.r + .00010*f.a;
    #ifdef TISSUE_SKIN
      diffuseColor.rgb *= vec3(.48,.26,.27);
      roughnessFactor -= .19*(1.-smoothstep(.04,.29,diffuseColor.r));
    #endif
  #endif
#endif`;

// Surface gradient in view space, in atlas units, independent of UV stretch.
const relief = `
vec3 dx = dFdx(-vViewPosition), dy = dFdy(-vViewPosition);
vec3 rx = cross(dy,normal), ry = cross(normal,dx);
float det = dot(dx,rx);
vec3 slope = (dFdx(height)*rx + dFdy(height)*ry) * sign(det) / max(abs(det),1.e-10);
#ifdef TISSUE_MUSCLE
  slope *= .27 * (f.a-.5) + .085 * (fine.a-.5);
#endif
normal = normalize(normal - slope / (1. + length(slope)));
`;
