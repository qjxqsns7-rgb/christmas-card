import { THEMES, THEME_ORDER, GREETING_PRESETS } from '../config/themes.js';
import {
  normalizeCardConfig,
  buildShareUrl,
  buildExportHtml,
} from '../config/cardConfig.js';

export class AppUI {
  constructor({ config, scene, musicBox, pristineHtml }) {
    this.config = { ...config };
    this.scene = scene;
    this.musicBox = musicBox;
    this.pristineHtml = pristineHtml;

    this.opened = false;
    this.pureMode = false;
    this.cardCollapsed = false;
    this.toastTimer = null;
    this.openTimers = [];

    this._cacheElements();
    this._renderPresets();
    this._renderThemeOptions();
    this._bindEvents();
    this._syncUI();
  }

  _cacheElements() {
    this.el = {
      uiLayer: document.getElementById('ui-layer'),
      introOverlay: document.getElementById('intro-overlay'),
      introTo: document.getElementById('intro-to'),
      introFrom: document.getElementById('intro-from'),
      btnOpenCard: document.getElementById('btn-open-card'),

      trackName: document.getElementById('track-name'),
      btnMusic: document.getElementById('btn-music'),
      btnTheme: document.getElementById('btn-theme'),
      themeBtnLabel: document.getElementById('theme-btn-label'),
      btnMorph: document.getElementById('btn-morph'),
      morphBtnLabel: document.getElementById('morph-btn-label'),
      btnPostcard: document.getElementById('btn-postcard'),
      btnPure: document.getElementById('btn-pure'),
      btnRestoreUi: document.getElementById('btn-restore-ui'),
      btnCustomize: document.getElementById('btn-customize'),
      customizeBtnLabel: document.getElementById('customize-btn-label'),

      greetingCard: document.getElementById('greeting-card'),
      cardTo: document.getElementById('card-to'),
      cardMsg: document.getElementById('card-msg'),
      cardFrom: document.getElementById('card-from'),
      btnCollapseCard: document.getElementById('btn-collapse-card'),
      btnWish: document.getElementById('btn-wish'),
      bottomHint: document.getElementById('bottom-hint'),

      studioBackdrop: document.getElementById('studio-backdrop'),
      btnCloseStudio: document.getElementById('btn-close-studio'),
      presetRow: document.getElementById('preset-row'),
      inputTo: document.getElementById('input-to'),
      inputMsg: document.getElementById('input-msg'),
      inputFrom: document.getElementById('input-from'),
      msgCount: document.getElementById('msg-count'),
      themeGrid: document.getElementById('theme-grid'),
      btnDownloadHtml: document.getElementById('btn-download-html'),
      btnCopyLink: document.getElementById('btn-copy-link'),
      btnPreviewUnwrap: document.getElementById('btn-preview-unwrap'),
      shareNote: document.getElementById('share-note'),

      toast: document.getElementById('toast'),
    };
  }

  _renderPresets() {
    this.el.presetRow.innerHTML = '';
    for (const preset of GREETING_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'preset-chip';
      btn.textContent = preset.label;
      btn.addEventListener('click', () => {
        this.config = normalizeCardConfig({
          ...this.config,
          to: preset.to,
          msg: preset.msg,
          from: preset.from,
          theme: preset.theme,
        });
        this.scene.setTheme(THEMES[this.config.theme]);
        this._syncUI();
        this._showToast(`已填入「${preset.label}」祝福模板`);
      });
      this.el.presetRow.appendChild(btn);
    }
  }

  _renderThemeOptions() {
    this.el.themeGrid.innerHTML = '';
    this.themeButtons = {};
    for (const id of THEME_ORDER) {
      const theme = THEMES[id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'theme-option';
      btn.dataset.themeId = id;
      btn.innerHTML = `
        <span class="theme-swatch" style="background: linear-gradient(135deg, ${theme.swatch[0]}, ${theme.swatch[1]});"></span>
        <span class="theme-meta">
          <div class="theme-name">${theme.name}</div>
          <div class="theme-sub">${theme.subtitle}</div>
        </span>
      `;
      btn.addEventListener('click', () => this.applyTheme(id));
      this.el.themeGrid.appendChild(btn);
      this.themeButtons[id] = btn;
    }
  }

  _bindEvents() {
    this.el.btnOpenCard.addEventListener('click', () => this.openCard());

    this.el.btnMusic.addEventListener('click', () => {
      const playing = this.musicBox.toggle();
      this.el.btnMusic.classList.toggle('is-active', playing);
      this._showToast(playing ? '八音盒旋律已开启' : '音乐已暂停');
    });

    this.musicBox.onTrackChange = (name, playing) => {
      this.el.btnMusic.classList.toggle('is-active', playing);
      this.el.trackName.textContent = playing ? `♪ ${name}` : '';
    };

    this.el.btnTheme.addEventListener('click', () => {
      const idx = THEME_ORDER.indexOf(this.config.theme);
      const nextId = THEME_ORDER[(idx + 1) % THEME_ORDER.length];
      this.applyTheme(nextId);
      this._showToast(`已切换至「${THEMES[nextId].name}」`);
    });

    this.el.btnMorph.addEventListener('click', () => {
      if (!this.opened) return;
      const assembled = this.scene.toggleMorph();
      this.el.morphBtnLabel.textContent = assembled ? '星河散开' : '聚合成树';
      this.el.btnMorph.classList.toggle('is-active', !assembled);
      this._showToast(assembled ? '万千星光汇聚成圣诞树' : '粒子散落成漫天星河');
    });

    this.el.btnPostcard.addEventListener('click', () => {
      const dataUrl = this.scene.capturePostcard(this.config);
      const safeName = this._safeFilename(this.config.to);
      this._triggerDownload(dataUrl, `MerryChristmas_${safeName}.png`);
      this._showToast('已生成并保存高清圣诞明信片');
    });

    this.el.btnPure.addEventListener('click', () => this.setPureMode(true));
    this.el.btnRestoreUi.addEventListener('click', () => this.setPureMode(false));

    this.el.btnCollapseCard.addEventListener('click', () => {
      this.cardCollapsed = !this.cardCollapsed;
      this.el.greetingCard.classList.toggle('is-collapsed', this.cardCollapsed);
      this.el.btnCollapseCard.textContent = this.cardCollapsed ? '展开' : '收起';
    });

    this.el.btnWish.addEventListener('click', () => {
      if (!this.scene.state.assembled) {
        this.scene.assembleTree(true);
        this.el.morphBtnLabel.textContent = '星河散开';
        this.el.btnMorph.classList.remove('is-active');
      }
      this.scene.triggerWishFireworks();
      this.musicBox.playWishSparkle();
      this._showToast('许愿星光已点亮 ✨');
    });

    // Double-click / double-tap canvas to launch celebratory wish fireworks
    this.scene.canvas.addEventListener('dblclick', () => {
      if (!this.opened) return;
      this.scene.triggerWishFireworks();
      this.musicBox.playWishSparkle();
    });

    // Studio open / close
    this.el.btnCustomize.addEventListener('click', () => this.openStudio());
    this.el.btnCloseStudio.addEventListener('click', () => this.closeStudio());
    this.el.studioBackdrop.addEventListener('click', (e) => {
      if (e.target === this.el.studioBackdrop) this.closeStudio();
    });

    // Live inputs
    const updateFromInputs = () => {
      this.config = normalizeCardConfig({
        ...this.config,
        to: this.el.inputTo.value || '亲爱的朋友',
        msg: this.el.inputMsg.value || '圣诞快乐，愿你永远被星光与温柔包围！',
        from: this.el.inputFrom.value || '你的好朋友',
      });
      this.el.msgCount.textContent = `${this.el.inputMsg.value.length} / 360`;
      this._syncDisplayTexts();
    };
    this.el.inputTo.addEventListener('input', updateFromInputs);
    this.el.inputMsg.addEventListener('input', updateFromInputs);
    this.el.inputFrom.addEventListener('input', updateFromInputs);

    // Download self-contained personalized HTML file
    this.el.btnDownloadHtml.addEventListener('click', () => {
      this._syncConfigFromStudioFields();
      const html = buildExportHtml(this.pristineHtml, this.config);
      const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const safeName = this._safeFilename(this.config.to);
      this._triggerDownload(url, `送给${safeName}的圣诞贺卡.html`, () => URL.revokeObjectURL(url));
      this._showToast(`已下载「送给${safeName}的圣诞贺卡.html」`);
    });

    // Copy share URL
    this.el.btnCopyLink.addEventListener('click', async () => {
      this._syncConfigFromStudioFields();
      const shareUrl = buildShareUrl(this.config);
      const copied = await this._copyText(shareUrl);
      if (window.location.protocol === 'file:') {
        this._showToast(copied ? '已复制链接（本地请优先发下载的 .html 文件）' : '本地打开建议使用上方下载 .html 文件发送');
      } else {
        this._showToast(copied ? '专属贺卡链接已复制到剪贴板' : '复制失败，请使用上方下载 .html 发送');
      }
    });

    // Preview opening animation
    this.el.btnPreviewUnwrap.addEventListener('click', () => {
      this._syncConfigFromStudioFields();
      this.closeStudio();
      this.resetToUnwrapPreview();
    });

    // Keyboard shortcuts
    window.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && this.el.studioBackdrop.classList.contains('is-open')) {
        this.closeStudio();
      } else if (!this.opened && (e.key === 'Enter' || e.key === ' ')) {
        if (document.activeElement !== this.el.btnOpenCard) {
          e.preventDefault();
          this.openCard();
        }
      }
    });
  }

  _syncConfigFromStudioFields() {
    this.config = normalizeCardConfig({
      ...this.config,
      to: this.el.inputTo.value,
      msg: this.el.inputMsg.value,
      from: this.el.inputFrom.value,
    });
    this._syncDisplayTexts();
  }

  applyTheme(themeId) {
    const theme = THEMES[themeId] || THEMES.classic;
    this.config.theme = theme.id;
    this.scene.setTheme(theme);

    const root = document.documentElement.style;
    root.setProperty('--accent', theme.uiAccent);
    root.setProperty('--accent-soft', theme.uiAccentSoft);
    root.setProperty('--border', theme.uiBorder);

    this.el.themeBtnLabel.textContent = theme.name;
    for (const [id, btn] of Object.entries(this.themeButtons)) {
      btn.classList.toggle('is-selected', id === theme.id);
    }
  }

  _clearOpenTimers() {
    for (const id of this.openTimers) clearTimeout(id);
    this.openTimers = [];
  }

  openCard() {
    if (this.opened) return;
    this.opened = true;
    this._clearOpenTimers();
    this.el.introOverlay.classList.add('is-hidden');
    this.el.morphBtnLabel.textContent = '星河散开';
    this.el.btnMorph.classList.remove('is-active');

    this.scene.assembleTree(true);
    this.musicBox.playBloomChime();

    this.openTimers.push(
      setTimeout(() => {
        if (this.opened) this.musicBox.start();
      }, 900),
      setTimeout(() => {
        if (!this.opened) return;
        this.el.greetingCard.classList.remove('is-hidden-before-open');
        this.el.bottomHint.classList.remove('is-hidden-before-open');
      }, 1150),
      setTimeout(() => {
        if (this.opened && this.scene && !this.scene.disposed) {
          this.scene.triggerWishFireworks();
        }
      }, 2750)
    );
  }

  resetToUnwrapPreview() {
    this.opened = false;
    this._clearOpenTimers();
    this.setPureMode(false);
    this.scene.assembleTree(false);
    this.el.introOverlay.classList.remove('is-hidden');
    this.el.greetingCard.classList.add('is-hidden-before-open');
    this.el.bottomHint.classList.add('is-hidden-before-open');
  }

  setPureMode(enabled) {
    this.pureMode = enabled;
    this.el.uiLayer.classList.toggle('is-pure', enabled);
    if (enabled) {
      this._showToast('已进入纯净观赏模式，点击右上角可恢复');
    }
  }

  openStudio() {
    if (!this.opened) {
      this.openCard();
    }
    this.el.inputTo.value = this.config.to;
    this.el.inputMsg.value = this.config.msg;
    this.el.inputFrom.value = this.config.from;
    this.el.msgCount.textContent = `${this.config.msg.length} / 360`;

    this.el.shareNote.textContent =
      window.location.protocol === 'file:'
        ? '提示：当前在本地直接打开网页。点击上方「下载专属贺卡文件 (.html)」，把文件直接发到微信、QQ 或邮箱，朋友打开就能直接看到你的专属祝福！'
        : '提示：你可以直接「下载专属贺卡文件 (.html)」发给朋友离线打开，也可以「复制网页链接」在线分享给 TA。';

    this.el.studioBackdrop.classList.add('is-open');
    this.el.studioBackdrop.setAttribute('aria-hidden', 'false');
  }

  closeStudio() {
    this.el.studioBackdrop.classList.remove('is-open');
    this.el.studioBackdrop.setAttribute('aria-hidden', 'true');
  }

  _syncUI() {
    this.applyTheme(this.config.theme);
    this._syncDisplayTexts();
    this.el.inputTo.value = this.config.to;
    this.el.inputMsg.value = this.config.msg;
    this.el.inputFrom.value = this.config.from;
    this.el.msgCount.textContent = `${this.config.msg.length} / 360`;
    this.el.customizeBtnLabel.textContent = this.config.shared ? '我也要制作' : '送给朋友';
  }

  _syncDisplayTexts() {
    this.el.introTo.textContent = `To ${this.config.to}`;
    this.el.introFrom.textContent = `From ${this.config.from}`;
    this.el.cardTo.textContent = `Dear ${this.config.to}`;
    this.el.cardMsg.textContent = this.config.msg;
    this.el.cardFrom.textContent = `From ${this.config.from} · 2026`;
    document.title = `Merry Christmas · 送给 ${this.config.to} 的3D粒子圣诞树贺卡`;
  }

  _safeFilename(name) {
    const cleaned = (name || '朋友').replace(/[\\/:*?"<>|\s]+/g, '_').slice(0, 20);
    return cleaned || '朋友';
  }

  _triggerDownload(href, filename, onDone) {
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    if (onDone) {
      setTimeout(onDone, 1500);
    }
  }

  async _copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch {
      // Fallback below
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch {
      return false;
    }
  }

  _showToast(message) {
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.el.toast.textContent = message;
    this.el.toast.classList.add('is-visible');
    this.toastTimer = setTimeout(() => {
      this.el.toast.classList.remove('is-visible');
    }, 2600);
  }
}
