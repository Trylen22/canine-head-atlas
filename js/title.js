import * as THREE from 'three';
import { makeMaterial } from './materials.js';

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
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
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
    const distance = 5.35 / Math.min(1.28, camera.aspect);
    camera.position.set(Math.sin(angle), .22, -Math.cos(angle)).normalize().multiplyScalar(distance).add(pivot);
    camera.lookAt(pivot);
    stage.renderer.render(scene, camera);
  }
  return {
    show() {
      host.append(stage.renderer.domElement);
      observer.observe(host);
      stage.controls.enabled = false;
      stage.titleFrame = render;
      angle = .48; last = 0; redraw = true;
    },
    hide() {
      observer.disconnect();
      stage.titleFrame = null;
      stage.host.append(stage.renderer.domElement);
      stage.controls.enabled = true;
      stage.resize();
      stage.renderer.domElement.focus({ preventScroll: true });
    },
  };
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
    screen.hidden = true;
    app.inert = false;
    hero.hide();
    enter(mode);
  }
  items.forEach((button, i) => {
    button.onfocus = button.onpointerenter = () => active(i);
    button.onclick = () => choose(button.dataset.mode);
  });
  byId('start').onclick = () => choose(items[current].dataset.mode);
  byId('btn-title').onclick = () => {
    app.inert = true;
    screen.hidden = false;
    hero.show();
    items[byId('btn-quiz').getAttribute('aria-pressed') === 'true' ? 1 : 0].focus();
  };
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
      if (skip || pending) choose(pending || 'direct');
      else hero.show();
    },
  };
}
