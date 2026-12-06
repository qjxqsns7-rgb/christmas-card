import { THEMES } from './config/themes.js';
import { loadInitialCardConfig } from './config/cardConfig.js';
import { ChristmasScene } from './scene/ChristmasScene.js';
import { MusicBoxPlayer } from './audio/musicBox.js';
import { AppUI } from './ui/AppUI.js';

// Capture pristine HTML before any DOM mutations so exported standalone HTML cards remain clean.
const PRISTINE_HTML = '<!DOCTYPE html>\n' + document.documentElement.outerHTML;

function bootstrap() {
  const config = loadInitialCardConfig();
  const initialTheme = THEMES[config.theme] || THEMES.classic;
  const canvas = document.getElementById('webgl-canvas');

  let scene;
  try {
    scene = new ChristmasScene(canvas, initialTheme);
  } catch (err) {
    console.error('WebGL initialization failed:', err);
    const fallback = document.getElementById('webgl-fallback');
    if (fallback) fallback.classList.add('is-visible');
    return;
  }

  const musicBox = new MusicBoxPlayer();
  const ui = new AppUI({
    config,
    scene,
    musicBox,
    pristineHtml: PRISTINE_HTML,
  });

  // Expose lightweight debug hook for automated verification if needed
  window.__CHRISTMAS_CARD__ = { scene, musicBox, ui };

  // Optional live FPS badge when ?fps=1 is passed in URL
  if (new URLSearchParams(window.location.search).has('fps')) {
    const badge = document.createElement('div');
    badge.id = 'fps-badge';
    badge.style.cssText =
      'position:fixed;right:14px;bottom:48px;z-index:80;padding:4px 10px;border-radius:999px;background:rgba(0,0,0,0.65);color:#8cf5b5;font:12px/1.4 monospace;pointer-events:none;border:1px solid rgba(255,255,255,0.2);';
    badge.textContent = 'FPS: --';
    document.body.appendChild(badge);
    scene.onFpsSample = (fps, dpr) => {
      badge.textContent = `FPS: ${fps} (dpr:${dpr})`;
    };
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
