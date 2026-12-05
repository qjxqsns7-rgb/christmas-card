import { build, transform } from 'esbuild';
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

async function runBuild() {
  const start = Date.now();

  const [templateHtml, rawCss, jsResult] = await Promise.all([
    fs.readFile(path.join(rootDir, 'src', 'template.html'), 'utf8'),
    fs.readFile(path.join(rootDir, 'src', 'styles.css'), 'utf8'),
    build({
      entryPoints: [path.join(rootDir, 'src', 'main.js')],
      bundle: true,
      minify: true,
      format: 'iife',
      target: ['es2020'],
      write: false,
      legalComments: 'none',
    }),
  ]);

  const jsCode = jsResult.outputFiles[0].text;
  if (/<\/script/i.test(jsCode)) {
    throw new Error('Bundled JS contains literal </script tag which would break inline HTML!');
  }

  const cssResult = await transform(rawCss, {
    loader: 'css',
    minify: true,
  });
  if (/<\/style/i.test(cssResult.code)) {
    throw new Error('Minified CSS contains literal </style tag!');
  }

  const finalHtml = templateHtml
    .replace('<!--INLINE_STYLE-->', () => `<style>${cssResult.code.trim()}</style>`)
    .replace('<!--INLINE_SCRIPT-->', () => `<script>${jsCode.trim()}</script>`);

  if (finalHtml.includes('<!--INLINE_STYLE-->') || finalHtml.includes('<!--INLINE_SCRIPT-->')) {
    throw new Error('Failed to replace inline markers cleanly!');
  }

  const outPath = path.join(rootDir, 'index.html');
  await fs.writeFile(outPath, finalHtml, 'utf8');

  const sizeKb = (Buffer.byteLength(finalHtml, 'utf8') / 1024).toFixed(1);
  console.log(`Built standalone greeting card: ${outPath} (${sizeKb} KB) in ${Date.now() - start}ms`);
}

runBuild().catch((err) => {
  console.error(err);
  process.exit(1);
});
