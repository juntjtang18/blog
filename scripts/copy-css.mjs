// The build copies the files the pages load next to the compiled classes: base.css, each skin's stylesheet, and the
// editor's stylesheet and script.
import { cpSync, readdirSync } from 'node:fs';

cpSync('src/ui/base.css', 'dist/ui/base.css');
for (const skin of readdirSync('src/ui/skins')) cpSync(`src/ui/skins/${skin}/${skin}.css`, `dist/ui/skins/${skin}/${skin}.css`);
for (const file of ['editor.css', 'editor.js']) cpSync(`src/ui/editor/${file}`, `dist/ui/editor/${file}`);
