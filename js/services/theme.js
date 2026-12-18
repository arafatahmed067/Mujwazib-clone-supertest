import{THEMES}from'../config.js';
/* The one place that applies a theme. IndexedDB is the source of truth; the localStorage
   mirror only lets theme-boot.js paint the right colours before the database opens. */
export function applyTheme(theme,remember){const root=document.documentElement;root.dataset.theme=THEMES.includes(theme)?theme:THEMES[0];
 document.querySelector('meta[name=theme-color]').content=getComputedStyle(root).getPropertyValue('--bg').trim();
 if(remember)try{localStorage.setItem('muwazib-theme',root.dataset.theme)}catch{}}
