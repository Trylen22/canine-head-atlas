import * as THREE from 'three';
import { makeMaterial } from './materials.js';

const reduced = matchMedia('(prefers-reduced-motion: reduce)');
const titleDistance = aspect => 5.35 / Math.min(1.28, aspect);

// Share the CT buffers, environment and renderer. A separate camera and material
// keep the title independent of study selections, clipping and layer opacity.
function turntable(stage, host) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(28, 1, .1, 20);
  scene.environment = stage.scene.environment;
  const material = makeMaterial('bone');
  material.vertexColors = true;
  material.envMapIntensity = .12;
  const pivot = stage.center.clone();
  for (const p of stage.parts.filter(p => p.tag === 'skull')) {
    scene.add(new THREE.Mesh(p.geometry, material));
  }
  scene.add(camera);
  for (const [color, power, x, y, z] of [
    [0xffe0ad, 4.1, -3, 5, 2], [0xabcfe9, .72, 4, 1, 3], [0x95ecff, 4.5, 3, 2, -3],
  ]) {
    const light = new THREE.DirectionalLight(color, power);
    light.position.set(x, y, z);
    camera.add(light, light.target);
  }
  let last = 0, angle = .48, redraw = true;
  const observer = new ResizeObserver(() => { redraw = true; });
  function render(now) {
    if (!redraw && (reduced.matches || now - last < 1000 / 30)) return;
    if (redraw) {
      const w = host.clientWidth, h = host.clientHeight;
      if (!w || !h) return;
      stage.renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      redraw = false;
    }
    if (last && !reduced.matches) angle += Math.min(100, now - last) * .000115;
    last = now;
    const distance = titleDistance(camera.aspect);
    camera.position.set(Math.sin(angle), .22, -Math.cos(angle)).normalize().multiplyScalar(distance).add(pivot);
    camera.lookAt(pivot);
    stage.renderer.render(scene, camera);
  }
  // Keep both rigs resident so changing the light balance never compiles a shader.
  const lights = camera.children.filter(o => o.isLight).map(light => [light, light.intensity, 0]);
  for (const source of [stage.key, stage.key2, stage.sky, stage.fill, stage.rim]) {
    const light = source.clone();
    light.castShadow = false;
    const parent = source.parent === stage.camera ? camera : scene;
    parent.add(light);
    if (light.target) parent.add(light.target);
    lights.push([light, 0, source.intensity]);
  }
  const bone = stage.parts.find(p => p.tag === 'skull')?.mats[0];
  function lightAt(t) {
    for (const [light, from, to] of lights) light.intensity = THREE.MathUtils.lerp(from, to, t);
    material.envMapIntensity = THREE.MathUtils.lerp(.12, bone?.envMapIntensity ?? .12, t);
  }

  // Extend the two viewport rectangles onto one fixed drawing buffer. Interpolate
  // the optical centre and orbit separately so even opposite views stay outside the skull.
  function travel() {
    observer.disconnect();
    const a = host.getBoundingClientRect(), b = stage.host.getBoundingClientRect();
    const w = innerWidth, h = innerHeight;
    const { renderer, controls } = stage;
    host.append(renderer.domElement);
    renderer.domElement.style.position = 'fixed';
    renderer.setSize(w, h, false);
    const start = new THREE.Spherical(titleDistance(a.width / a.height),
      Math.atan2(1, .22), Math.PI - angle);
    const end = new THREE.Spherical().setFromVector3(stage.camera.position.clone().sub(controls.target));
    const delta = end.theta - start.theta;
    end.theta = start.theta + Math.atan2(Math.sin(delta), Math.cos(delta));
    const target = new THREE.Vector3();
    let previous;
    return t => {
      if (previous === t) return;
      previous = t;
      const mix = (x, y) => THREE.MathUtils.lerp(x, y, t);
      target.lerpVectors(pivot, controls.target, t);
      camera.position.setFromSphericalCoords(mix(start.radius, end.radius),
        mix(start.phi, end.phi), mix(start.theta, end.theta)).add(target);
      camera.lookAt(target);
      camera.fov = mix(28, stage.camera.fov);
      camera.setViewOffset(mix(a.width, b.width), mix(a.height, b.height),
        -mix(a.left, b.left), -mix(a.top, b.top), w, h);
      lightAt(t);
      renderer.render(scene, camera);
    };
  }
  return {
    travel,
    show() {
      host.append(stage.renderer.domElement);
      observer.observe(host);
      stage.controls.enabled = false;
      stage.titleFrame = render;
      camera.clearViewOffset();
      camera.fov = 28;
      lightAt(0);
      last = 0; redraw = true;
      render(performance.now());
    },
    hide() {
      observer.disconnect();
      stage.titleFrame = null;
      stage.host.append(stage.renderer.domElement);
      stage.controls.enabled = true;
      stage.renderer.domElement.focus({ preventScroll: true });
    },
  };
}

const ramp = THREE.MathUtils.smoothstep;

// Time runs from the menu to the atlas. Reverse the same cues on the way back.
function handoff(stage, hero, back, done) {
  const { renderer, host } = stage, canvas = renderer.domElement;
  // Save the fully lit atlas frame while the shared renderer moves the bare CT.
  // The live canvas takes its place at exactly the same projection on entry.
  if (back) renderer.render(stage.scene, stage.camera);
  else stage.prepareAtlas();
  const still = document.createElement('canvas');
  still.width = canvas.width;
  still.height = canvas.height;
  still.getContext('2d').drawImage(canvas, 0, 0);
  host.append(still);
  const move = hero.travel();
  const cues = [];
  function cue(selector, start, end, x = 0, y = 0) {
    for (const el of document.querySelectorAll(selector)) {
      cues.push({ el, start, end, x, y });
    }
  }
  cue('.mast, .caption, .dial', 310, 0);
  cue('.title-copy > *:not([hidden])', 360, 0, -18);
  cue('#title-screen', 905, 610);
  cue('.app:not(.full) #panel-terms', 665, 1020, -20);
  cue('.app:not(.full) #panel-tools', 710, 1065, 20);
  cue('.topbar, #quiz-float', 775, 1100, 0, -10);
  cue('.viewbar, .compass, #tabbar', 775, 1100, 0, 10);
  cue('#labels, #leaders', 875, 1140);
  function paint(ms) {
    move(ramp(ms, 0, 620));
    for (const { el, start, end, x, y } of cues) {
      const opacity = start < end ? ramp(ms, start, end) : 1 - ramp(ms, end, start);
      el.style.opacity = opacity;
      if (x || y) el.style.translate = `${x * (1 - opacity)}px ${y * (1 - opacity)}px`;
    }
  }
  function finish() {
    still.remove();
    canvas.style.position = '';
    for (const { el } of cues) {
      el.style.opacity = '';
      el.style.translate = '';
    }
    if (!back) {
      renderer.setSize(stage.width, stage.height, false);
      renderer.render(stage.scene, stage.camera);
    }
    done();
  }
  const duration = 1140;
  paint(back ? duration : 0);
  const start = performance.now();
  stage.titleFrame = now => {
    const elapsed = now - start;
    if (elapsed >= duration) finish();
    else paint(back ? duration - elapsed : elapsed);
  };
  return finish;
}

export function titleMenu(stage, skip, enter) {
  const byId = id => document.getElementById(id);
  const screen = byId('title-screen'), app = byId('app'), credits = byId('credits');
  const items = [...screen.querySelectorAll('[data-mode]')];
  let current = 0, hero, ready = false, pending;
  stage.titleFrame = () => {};
  function active(i) {
    current = (i + items.length) % items.length;
    items.forEach((button, j) => button.classList.toggle('active', current === j));
  }
  let finish;
  function switchMode(mode) {
    const back = mode === 'title';
    app.inert = screen.inert = true;
    screen.hidden = false;
    stage.controls.enabled = false;
    if (back) active(byId('btn-quiz').getAttribute('aria-pressed') === 'true' ? 1 : 0);
    else enter(mode);

    function done() {
      finish = null;
      screen.inert = false;
      screen.hidden = !back;
      app.inert = back;
      if (back) {
        hero.show();
        items[current].focus({ preventScroll: true });
      } else {
        hero.hide();
        if (stage.width !== stage.host.clientWidth || stage.height !== stage.host.clientHeight) stage.resize();
      }
    }
    if (stage.instant || reduced.matches) {
      done();
      if (!back) stage.prepareAtlas();
    } else {
      finish = handoff(stage, hero, back, done);
    }
  }
  function skipMotion(e) {
    if (!finish) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    finish();
  }
  for (const event of ['keydown', 'click']) window.addEventListener(event, skipMotion, true);
  window.addEventListener('resize', () => finish?.());
  reduced.addEventListener('change', () => finish?.());

  function choose(mode) {
    if (mode === 'credits') {
      pending = null;
      credits.showModal();
      return;
    }
    if (!ready) {
      pending = mode;
      byId('load-text').textContent = mode === 'quiz' ? 'Starting quiz…' : 'Opening atlas…';
      return;
    }
    switchMode(mode);
  }
  items.forEach((button, i) => {
    button.onfocus = button.onpointerenter = () => active(i);
    button.onclick = () => choose(button.dataset.mode);
  });
  byId('start').onclick = () => choose(items[current].dataset.mode);
  byId('btn-title').onclick = () => switchMode('title');
  window.addEventListener('keydown', e => {
    if (screen.hidden || credits.open || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key.startsWith('Arrow')) {
      active(current + (['ArrowUp', 'ArrowLeft'].includes(e.key) ? -1 : 1));
      items[current].focus();
    } else if (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape') {
      if (!e.repeat) choose(e.key === 'Escape' ? 'explore' : items[current].dataset.mode);
    } else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  });
  return {
    progress(value) {
      byId('load-bar').value = value;
      if (!pending) byId('load-text').textContent = 'Loading skull · ' + Math.floor(value) + '%';
    },
    finish() {
      ready = true;
      byId('load-bar').value = 100;
      hero = turntable(stage, byId('turntable'));
      byId('loading').hidden = true;
      byId('start').hidden = false;
      if (skip) {
        screen.hidden = true;
        app.inert = false;
        hero.hide();
        stage.resize();
      } else if (pending) {
        choose(pending);
      } else {
        // Warm the study shaders and shadow map while the title is loading.
        stage.prepareAtlas();
        hero.show();
      }
    },
  };
}
