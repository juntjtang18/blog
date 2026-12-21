// The build copies the stylesheets next to the compiled classes: base.css, and each skin's.
import { cpSync, readdirSync } from 'node:fs';

cpSync('src/ui/base.css', 'dist/ui/base.css');
for (const skin of readdirSync('src/ui/skins')) cpSync(`src/ui/skins/${skin}/${skin}.css`, `dist/ui/skins/${skin}/${skin}.css`);
