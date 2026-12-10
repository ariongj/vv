import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
const css = readFileSync(new URL('../app/theme.css',import.meta.url),'utf8');
const layout = readFileSync(new URL('../app/layout.tsx',import.meta.url),'utf8');
test('approved palette is shared; dark mode requires both a phone viewport and OS preference',()=>{
  for(const hex of ['141B2D','F3F5F9','FFFFFF','E2E6EE','6A7284','C5CCD9','D92831','EEF1F7','0F1420','171E2E','2A3347','A2ABBE','5D6980','FF5C60']) assert.ok(css.includes('#'+hex));
  assert.match(css,/@media \(max-width: 760px\) and \(prefers-color-scheme: dark\)/);
  assert.match(css,/0 1px 2px rgba\(20,27,45,\.05\), 0 6px 20px -12px rgba\(20,27,45,\.18\)/);
});
test('headings use Manrope and body uses IBM Plex Sans with self-hosted font loaders',()=>{
  assert.match(layout,/Manrope, IBM_Plex_Sans/);
  assert.match(layout,/latin-ext/);
  assert.ok(layout.indexOf('import "./theme.css"')>layout.indexOf('import "./header-donations.css"'));
  assert.match(css,/body \{ font-family: var\(--font-body\)/);
  assert.match(css,/font-family: var\(--font-heading\), Manrope/);
  assert.match(css,/\.metric-panel\.accent :is\(span,p,small\)/);
});
test('primary action labels retain readable contrast in both themes',()=>{
  const luminance=hex=>{
    const channels=hex.match(/../g).map(c=>parseInt(c,16)/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
    return channels[0]*.2126+channels[1]*.7152+channels[2]*.0722;
  };
  for(const [fg,bg] of [['FFFFFF','D92831'],['141B2D','FF5C60'],['6A7284','FFFFFF'],['A2ABBE','171E2E']]){
    const values=[luminance(fg),luminance(bg)].sort((a,b)=>b-a);
    assert.ok((values[0]+.05)/(values[1]+.05)>=4.5,`Contrast ${fg}/${bg}`);
  }
});
