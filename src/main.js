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
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', bootstrap, { once: true });
} else {
  bootstrap();
}
