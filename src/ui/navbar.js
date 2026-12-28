/**
 * Navbar Module - Manages navigation bar, tabs, language selector, and mobile sidebar
 * This is extracted from mainapp.js to reduce file complexity
 */

import { getCurrentLanguage, setLanguage, languages, getTabLabel, getHelpHtml, getUILabel } from './help.js';
import { makeFloating, makeCloseButton } from './floatingPanels.js';
import { getAboutHtml } from './about.js';
import { tabs as TabsConfig } from './tabs.ts';

// Navbar setup - replaces ~600 lines from mainapp.js
export function setupNavbar() {
  const panels = {};
  const panelHideTimers = {};

  // Inline SVG icons per tab (stroke-based, inherit currentColor).
  const svgIcon = (inner) => `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" style="flex:0 0 auto;opacity:0.85">${inner}</svg>`;
  const TAB_ICONS = {
    Home: svgIcon('<path d="M3 10.5 12 3l9 7.5"/><path d="M5 9.5V21h14V9.5"/>'),
    Environment: svgIcon('<path d="M3 19h18"/><path d="M6 19l5-9 3 5 2-3 4 7"/>'),
    Scene: svgIcon('<path d="M12 3 3 8l9 5 9-5-9-5Z"/><path d="M3 13l9 5 9-5"/>'),
    Object: svgIcon('<path d="M12 3 4 7v10l8 4 8-4V7l-8-4Z"/><path d="M4 7l8 4 8-4M12 11v10"/>'),
    Shapes: svgIcon('<circle cx="7.5" cy="7.5" r="4"/><path d="M14 3.5h6.5V10H14z"/><path d="M7.5 13.5 12 21H3z"/><path d="M17.2 13.5c2 0 3.3 1.6 3.3 3.5s-1.3 3.5-3.3 3.5-3.2-1.6-3.2-3.5"/>'),
    Gizmo: svgIcon('<path d="M12 2v20M2 12h20M12 2 9 5M12 2l3 3M12 22l-3-3M12 22l3-3M2 12l3-3M2 12l3 3M22 12l-3-3M22 12l-3 3"/>'),
    Export: svgIcon('<path d="M12 3v12"/><path d="M8 11l4 4 4-4"/><path d="M4 19h16"/>'),
    About: svgIcon('<circle cx="12" cy="12" r="9"/><path d="M12 11v5"/><circle cx="12" cy="8" r="0.8" fill="currentColor" stroke="none"/>'),
    Help: svgIcon('<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.8.4-1 .9-1 1.7"/><circle cx="12" cy="16.5" r="0.8" fill="currentColor" stroke="none"/>')
  };
  const GLOBE_SVG = `<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.7" style="flex:0 0 auto;opacity:0.85"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/></svg>`;

  // Top navigation bar — left-aligned, hugs its content, never wraps (scrolls
  // horizontally if it overflows) and collapses to a hamburger on mobile.
  const navBar = document.createElement('div');
  navBar.style.cssText = `
    position: fixed;
    top: 12px;
    left: 12px;
    transform: none;
    z-index: 1560; /* above the gizmo/stats panels, below the dock */
    display: flex;
    align-items: center;
    gap: 6px;
    background: rgba(20,20,22,0.7);
    padding: 6px 10px;
    border-radius: 8px;
    backdrop-filter: blur(6px);
    flex-wrap: nowrap;
    max-width: calc(100vw - 24px);
  `;
  document.body.appendChild(navBar);

  // Grip (drag handle) on the left and a close button pinned to the right end
  // (order keeps it last even when mainapp appends more controls).
  const navGrip = document.createElement('div');
  navGrip.className = 'tc-nav-grip';
  navGrip.title = getUILabel('drag', getCurrentLanguage());
  navGrip.innerHTML = '<svg viewBox="0 0 12 20" width="9" height="16" fill="currentColor"><circle cx="3" cy="4" r="1.6"/><circle cx="9" cy="4" r="1.6"/><circle cx="3" cy="10" r="1.6"/><circle cx="9" cy="10" r="1.6"/><circle cx="3" cy="16" r="1.6"/><circle cx="9" cy="16" r="1.6"/></svg>';
  navGrip.style.cssText = 'display:flex; align-items:center; align-self:stretch; padding:0 4px; margin-left:-4px; color:rgba(255,255,255,0.45); flex:0 0 auto; border-radius:5px;';
  navBar.appendChild(navGrip);
  const navClose = makeCloseButton(getUILabel('close', getCurrentLanguage()));
  navClose.style.order = '99';
  navClose.style.color = '#fff';
  navClose.style.marginLeft = '2px';
  navBar.appendChild(navClose);
  const MENU_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" style="flex:0 0 auto"><path d="M4 6h16M4 12h16M4 18h16"/></svg>';
  let navFloat = null; // set up below, once the bar has its content

  // Mobile overlay
  const mobileOverlay = document.createElement('div');
  mobileOverlay.style.cssText = `
    position: fixed; top: 0; left: 0; right: 0; bottom: 0;
    background: rgba(0, 0, 0, 0.5); z-index: 1999; display: none;
    opacity: 0; transition: opacity 0.3s ease;
  `;
  document.body.appendChild(mobileOverlay);

  // Mobile sidebar
  const mobileSidebar = document.createElement('div');
  mobileSidebar.style.cssText = `
    position: fixed; top: 0; right: 0; bottom: 0;
    width: 30%; min-width: 200px; max-width: 300px;
    background: rgba(15,15,20,0.95); backdrop-filter: blur(12px);
    z-index: 2000; transform: translateX(100%); transition: transform 0.3s ease;
    overflow-y: auto; padding: 20px;
    box-shadow: -4px 0 20px rgba(0,0,0,0.5);
  `;
  document.body.appendChild(mobileSidebar);

  // Hamburger button
  const hamburgerBtn = document.createElement('button');
  hamburgerBtn.innerHTML = '☰';
  hamburgerBtn.style.cssText = `
    display: none; padding: 8px 12px; border: none;
    background: rgba(35,120,200,0.3); color: #fff; cursor: pointer;
    border-radius: 6px; font-size: 18px; line-height: 1;
    transition: background 0.2s ease; min-height: 44px; min-width: 44px;
    margin-right: auto;
  `;
  navBar.appendChild(hamburgerBtn);

  // Tab container
  const tabsContainer = document.createElement('div');
  tabsContainer.className = 'tc-navbar-tabs';
  tabsContainer.style.cssText = `
    display: flex; align-items: center; gap: 6px; flex: 0 1 auto; min-width: 0;
    flex-wrap: nowrap; overflow-x: auto; overflow-y: hidden;
    scroll-behavior: smooth; -webkit-overflow-scrolling: touch;
  `;
  navBar.appendChild(tabsContainer);

  // Active object info now lives in the bottom-left stats overlay (see mainapp.js).
  // We still expose an element so callers have a stable target to write into;
  // mainapp relocates/styles it inside the stats panel.
  const activeInfo = document.createElement('div');

  // Helper: toggle mobile sidebar
  function toggleMobileSidebar(open) {
    hamburgerBtn.innerHTML = open ? '✕' : '☰';
    mobileSidebar.dataset.open = open ? 'true' : 'false';
    if (open) {
      mobileOverlay.style.display = 'block';
      setTimeout(() => (mobileOverlay.style.opacity = '1'), 10);
      mobileSidebar.style.transform = 'translateX(0)';
    } else {
      mobileOverlay.style.opacity = '0';
      mobileSidebar.style.transform = 'translateX(100%)';
      setTimeout(() => (mobileOverlay.style.display = 'none'), 300);
    }
  }

  mobileOverlay.addEventListener('click', () => toggleMobileSidebar(false));
  hamburgerBtn.addEventListener('click', () => {
    toggleMobileSidebar(mobileSidebar.dataset.open !== 'true');
  });

  // Helper: create styled tab button (icon + label)
  function makeTab(label, name) {
    const btn = document.createElement('button');
    const icon = (name && TAB_ICONS[name]) ? TAB_ICONS[name] : '';
    btn.innerHTML = `${icon}<span class="tc-tab-label">${label}</span>`;
    btn.style.cssText = `
      display: inline-flex; align-items: center; gap: 7px;
      padding: 6px 11px; border: none; background: transparent;
      color: #fff; cursor: pointer; border-radius: 6px; position: relative;
      transition: background 0.25s ease, box-shadow 0.3s ease, transform 0.18s ease;
      box-shadow: 0 0 0px rgba(0,180,255,0); white-space: nowrap;
    `;
    btn.addEventListener('mouseenter', () => {
      if (!btn.dataset.active) {
        btn.style.background = 'rgba(35,120,200,0.18)';
        btn.style.boxShadow = '0 0 8px rgba(0,170,255,0.55), 0 0 16px rgba(0,120,255,0.35)';
      }
    });
    btn.addEventListener('mouseleave', () => {
      if (!btn.dataset.active) {
        btn.style.background = 'transparent';
        btn.style.boxShadow = '0 0 0px rgba(0,180,255,0)';
      }
    });
    ['mousedown', 'touchstart'].forEach(evt => {
      btn.addEventListener(evt, () => (btn.style.transform = 'translateY(1px) scale(0.97)'));
    });
    ['mouseup', 'touchend'].forEach(evt => {
      btn.addEventListener(evt, () => (btn.style.transform = 'none'));
    });
    return btn;
  }

  // Helper: set panel visibility
  function setPanelVisible(key, visible) {
    if (!panels[key]) return;
    clearTimeout(panelHideTimers[key]);
    if (visible) {
      panels[key].style.display = 'block';
      setTimeout(() => {
        panels[key].style.opacity = '1';
        panels[key].style.transform = 'translateY(0px) scale(1)';
      }, 10);
    } else {
      panels[key].style.opacity = '0';
      panels[key].style.transform = 'translateY(-8px) scale(0.98)';
      panelHideTimers[key] = setTimeout(() => {
        panels[key].style.display = 'none';
      }, 220);
    }
  }

  // Helper: show specific tab
  function showTab(name) {
    Object.keys(panels).forEach(k => setPanelVisible(k, false));
    if (!panels[name]) return;
    
    const triggerBtn = document.querySelector(`button[data-tab="${name}"]`) ||
                       Array.from(document.querySelectorAll('button[data-tab]')).find(b => b.dataset.tab === name);
    // Keep the user's chosen position for panels they've dragged.
    // On phones the tab buttons are hidden (hamburger menu), so anchor the
    // panel to the navbar itself instead of a zero-sized button.
    const anchorRect = () => {
      const r = triggerBtn ? triggerBtn.getBoundingClientRect() : null;
      return (r && r.width > 0) ? r : navBar.getBoundingClientRect();
    };
    if (panels[name].dataset.userMoved !== '1') {
      const rect = anchorRect();
      const minW = Math.min(320, window.innerWidth - 24);
      panels[name].style.minWidth = minW + 'px';
      let left = Math.max(12, rect.left);
      let top = rect.bottom + 8;

      const pw = Math.max(panels[name].offsetWidth || 0, minW);
      if (left + pw > window.innerWidth - 12) {
        left = Math.max(12, window.innerWidth - pw - 12);
      }
      panels[name].style.left = left + 'px';
      panels[name].style.top = top + 'px';
    }
    setPanelVisible(name, true);
    // The navbar can be dragged anywhere: when the panel would run off the
    // bottom of the screen, open it above its button instead.
    if (panels[name].dataset.userMoved !== '1') {
      const rect = anchorRect();
      const ph = panels[name].offsetHeight;
      if (rect.bottom + 8 + ph > window.innerHeight - 12 && rect.top - 8 - ph >= 12) {
        panels[name].style.top = (rect.top - 8 - ph) + 'px';
      }
    }

    // Special handling for Scene tab
    if (name === 'Scene' && window.scenePanelAPI?.buildScenePresets) {
      try { window.scenePanelAPI.buildScenePresets(); } catch (e) {}
    }
    
    // Update active styling
    Array.from(document.querySelectorAll('button[data-tab]')).forEach(b => {
      if (b.dataset.tab === name) {
        b.dataset.active = '1';
        b.style.background = 'rgba(35,120,200,0.28)';
        b.style.boxShadow = '0 0 10px rgba(0,200,255,0.75), 0 0 24px rgba(0,140,255,0.45)';
      } else {
        delete b.dataset.active;
        b.style.background = 'transparent';
        b.style.boxShadow = '0 0 0px rgba(0,0,0,0)';
      }
    });
  }

  // Add tab button
  function addTabButton(name) {
    const currentLang = getCurrentLanguage();
    const btn = makeTab(getTabLabel(name, currentLang), name);
    btn.dataset.tab = name;
    btn.addEventListener('click', () => {
      showTab(name);
      if (window.innerWidth <= 768) {
        toggleMobileSidebar(false);
        btn.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' });
      }
    });
    tabsContainer.appendChild(btn);

    // Mobile version
    const mobileBtn = makeTab(getTabLabel(name, currentLang), name);
    mobileBtn.dataset.tab = name;
    mobileBtn.style.cssText = `width: 100%; margin-bottom: 8px; text-align: left; padding: 12px 16px; ${mobileBtn.style.cssText}`;
    mobileBtn.addEventListener('click', () => { showTab(name); toggleMobileSidebar(false); });
    mobileSidebar.appendChild(mobileBtn);

    // Create panel
    const panel = document.createElement('div');
    panel.className = 'tc-panel';
    panel.style.cssText = `
      position: fixed; transform: translateY(-8px) scale(0.98); z-index: 1550;
      background: rgba(15,15,20,0.88); backdrop-filter: blur(8px) saturate(120%);
      border: 1px solid rgba(255,255,255,0.08); box-shadow: 0 10px 28px rgba(0,0,0,0.35);
      color: #fff; padding: 12px; border-radius: 10px; min-width: 320px;
      max-height: min(70vh, calc(100vh - 72px)); overflow: auto; opacity: 0; display: none;
      font-family: var(--tc-font); font-size: 13px; line-height: 1.45;
      transition: transform 360ms cubic-bezier(0.2, 0.8, 0.2, 1.2), opacity 360ms cubic-bezier(0.2, 0.8, 0.2, 1);
    `;
    document.body.appendChild(panel);
    panels[name] = panel;
  }

  // Build tabs (packed to the left — no spacer split)
  TabsConfig.left.forEach(addTabButton);
  TabsConfig.right.forEach(addTabButton);
  TabsConfig.tail.forEach(addTabButton);

  // Language selector
  const langListeners = [];
  function onLanguageChange(fn) { if (typeof fn === 'function') langListeners.push(fn); }
  function updateLanguage(newLang) {
    setLanguage(newLang);
    document.documentElement.lang = newLang;
    const langBtn = document.querySelector('button[data-lang-selector]');
    const langData = languages.find(l => l.code === newLang);
    if (langBtn && langData) langBtn.innerHTML = `${GLOBE_SVG}<span>${newLang.toUpperCase()}</span>`;

    document.querySelectorAll('button[data-tab]').forEach(btn => {
      const lbl = btn.querySelector('.tc-tab-label');
      if (lbl) lbl.textContent = getTabLabel(btn.dataset.tab, newLang);
      else btn.textContent = getTabLabel(btn.dataset.tab, newLang);
    });
    
    if (panels['Help']) panels['Help'].innerHTML = getHelpHtml(newLang);
    if (panels['About']) {
      const select = panels['About'].querySelector('#aboutLang');
      if (select) select.value = newLang;
      const content = panels['About'].querySelector('#aboutContent');
      if (content) content.innerHTML = getAboutHtml(newLang);
    }
    if (window.exportPanelAPI?.updateLanguage) window.exportPanelAPI.updateLanguage();
    if (navFloat) navFloat.setLabel(getUILabel('menu', newLang));
    navClose.title = getUILabel('close', newLang);
    navGrip.title = getUILabel('drag', newLang);
    // Notify other modules (e.g. gizmo/physics buttons owned by mainapp) so they
    // re-label their own controls in the new language.
    langListeners.forEach(fn => { try { fn(newLang); } catch (e) {} });
  }

  document.documentElement.lang = getCurrentLanguage();
  const langContainer = document.createElement('div');
  langContainer.style.position = 'relative';
  const currentLangData = languages.find(l => l.code === getCurrentLanguage()) || languages[0];
  
  const langBtn = document.createElement('button');
  langBtn.setAttribute('data-lang-selector', 'true');
  langBtn.innerHTML = `${GLOBE_SVG}<span>${currentLangData.code.toUpperCase()}</span>`;
  langBtn.style.cssText = `
    display: inline-flex; align-items: center; gap: 6px;
    padding: 6px 10px; background: rgba(60,60,70,0.9); color: #fff;
    border: 1px solid rgba(100,100,120,0.5); border-radius: 6px; cursor: pointer;
    font-size: 11px; font-weight: 600; transition: all 0.2s;
  `;

  const langDropdown = document.createElement('div');
  langDropdown.style.cssText = `
    display: none; position: absolute; top: 100%; right: 0; margin-top: 4px;
    background: rgba(30,30,35,0.95); border: 1px solid rgba(100,100,120,0.5);
    border-radius: 6px; backdrop-filter: blur(8px); max-height: 400px; overflow-y: auto;
    z-index: 10000; min-width: 180px; box-shadow: 0 4px 12px rgba(0,0,0,0.3);
  `;

  languages.forEach(lang => {
    const item = document.createElement('div');
    item.style.cssText = `
      padding: 8px 12px; cursor: pointer; transition: background 0.2s;
      display: flex; align-items: center; gap: 8px; font-size: 12px; color: #fff;
    `;
    item.innerHTML = `<span style="font-size:16px">${lang.flag}</span> <span>${lang.name}</span>`;
    item.addEventListener('mouseenter', () => (item.style.background = 'rgba(60,60,80,0.8)'));
    item.addEventListener('mouseleave', () => (item.style.background = 'transparent'));
    item.addEventListener('click', () => {
      updateLanguage(lang.code);
      langDropdown.style.display = 'none';
    });
    langDropdown.appendChild(item);
  });

  langBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    langDropdown.style.display = langDropdown.style.display === 'none' ? 'block' : 'none';
  });
  langBtn.addEventListener('mouseenter', () => {
    langBtn.style.background = 'rgba(80,80,100,0.9)';
    langBtn.style.borderColor = 'rgba(120,120,150,0.7)';
  });
  langBtn.addEventListener('mouseleave', () => {
    langBtn.style.background = 'rgba(60,60,70,0.9)';
    langBtn.style.borderColor = 'rgba(100,100,120,0.5)';
  });
  
  document.addEventListener('click', () => { langDropdown.style.display = 'none'; });
  langContainer.appendChild(langBtn);
  langContainer.appendChild(langDropdown);
  tabsContainer.appendChild(langContainer);

  // Mobile language section
  const mobileLangSection = document.createElement('div');
  mobileLangSection.style.cssText = `margin-top: 20px; padding-top: 20px; border-top: 1px solid rgba(255,255,255,0.1);`;
  languages.forEach(lang => {
    const item = document.createElement('button');
    item.style.cssText = `
      width: 100%; padding: 12px 16px; cursor: pointer; transition: background 0.2s;
      display: flex; align-items: center; gap: 8px; font-size: 14px; color: #fff;
      background: transparent; border: none; border-radius: 6px; margin-bottom: 4px; text-align: left;
    `;
    item.innerHTML = `<span style="font-size:20px">${lang.flag}</span> <span>${lang.name}</span>`;
    item.addEventListener('mouseenter', () => (item.style.background = 'rgba(60,60,80,0.8)'));
    item.addEventListener('mouseleave', () => (item.style.background = 'transparent'));
    item.addEventListener('click', () => { updateLanguage(lang.code); toggleMobileSidebar(false); });
    mobileLangSection.appendChild(item);
  });
  mobileSidebar.appendChild(mobileLangSection);

  // Responsive handler
  function updateMobileMenu() {
    const isMobile = window.innerWidth <= 768;
    hamburgerBtn.style.display = isMobile ? 'block' : 'none';
    if (isMobile) {
      tabsContainer.style.display = 'none';
    } else {
      tabsContainer.style.display = 'flex';
      toggleMobileSidebar(false);
    }
  }
  window.addEventListener('resize', updateMobileMenu);
  updateMobileMenu();

  // Close panels on outside click. The Object panel stays open so the object can
  // be worked on in the scene next to it; it closes with ✕, Esc or another tab.
  window.addEventListener('pointerdown', (e) => {
    const inNav = navBar.contains(e.target);
    let inPanel = false;
    Object.values(panels).forEach(p => { if (p.contains(e.target)) inPanel = true; });
    if (!inNav && !inPanel) Object.keys(panels).forEach(k => { if (k !== 'Object') setPanelVisible(k, false); });
  });
  // Esc closes the open panel (unless a text field is being edited).
  window.addEventListener('keydown', (e) => {
    if (e.key !== 'Escape' || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName || '')) return;
    Object.keys(panels).forEach(k => setPanelVisible(k, false));
  });
  // Keep open panels on screen when the window shrinks or the phone rotates.
  window.addEventListener('resize', () => {
    Object.values(panels).forEach(p => {
      if (p.style.display === 'none') return;
      const r = p.getBoundingClientRect();
      const left = Math.max(12, Math.min(r.left, window.innerWidth - r.width - 12));
      const top = Math.max(12, Math.min(r.top, window.innerHeight - r.height - 12));
      if (left !== r.left) p.style.left = left + 'px';
      if (top !== r.top) p.style.top = top + 'px';
    });
  });

  // Draggable (magnetic) and closable; closing it hides the open tab panels too.
  navFloat = makeFloating(navBar, {
    key: 'navbar', handle: navGrip, closeButton: navClose,
    label: getUILabel('menu', getCurrentLanguage()), icon: MENU_ICON,
    onChange: (visible) => { if (!visible) Object.keys(panels).forEach(k => setPanelVisible(k, false)); }
  });

  return { navBar, panels, toggleMobileSidebar, showTab, hidePanel: (name) => setPanelVisible(name, false), activeInfo, updateLanguage, onLanguageChange, navFloat };
}
