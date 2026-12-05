import fs from 'node:fs/promises';
import vm from 'node:vm';
import {
  encodeConfigToToken,
  decodeTokenToConfig,
  buildExportHtml,
} from '../src/config/cardConfig.js';

async function main() {
  const sample = {
    to: '小琳 ✨',
    msg: '冬日快乐！\n星河常明。',
    from: '阿杰',
    theme: 'rose',
    shared: false,
  };

  const token = encodeConfigToToken(sample);
  const decoded = decodeTokenToConfig(token);
  if (
    decoded.to !== sample.to ||
    decoded.msg !== sample.msg ||
    decoded.from !== sample.from ||
    decoded.theme !== 'rose' ||
    decoded.shared !== true
  ) {
    throw new Error('Token roundtrip mismatch');
  }

  // Test dangerous </script> and $& / $$ string safety inside exported greeting
  const tricky = {
    to: 'Test</script>User$&',
    msg: 'Hello <script>alert(1)</script> $$ $& $1 Christmas!',
    from: 'Sender$$',
    theme: 'aurora',
  };

  const html = await fs.readFile('./index.html', 'utf8');
  if (html.includes('<!--INLINE_SCRIPT-->') || html.includes('<!--INLINE_STYLE-->')) {
    throw new Error('Built index.html still contains inline marker comments');
  }

  // Parse inline bundle script via Node vm.Script to guarantee zero JS SyntaxError
  const scriptMatches = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  if (scriptMatches.length !== 1) {
    throw new Error(`Expected exactly 1 inline bundle <script>, found ${scriptMatches.length}`);
  }
  new vm.Script(scriptMatches[0][1], { filename: 'index.html:inline-bundle.js' });
  const exported = buildExportHtml(html, tricky);
  const match = exported.match(
    /<script[^>]*id="card-preset"[^>]*>([\s\S]*?)<\/script>/
  );
  if (!match) {
    throw new Error('Missing card-preset in exported HTML');
  }
  const parsed = JSON.parse(match[1]);
  if (parsed.to !== tricky.to || parsed.msg !== tricky.msg || parsed.shared !== true) {
    throw new Error('Exported tricky preset mismatch');
  }

  console.log(
    `Verification passed! Token length=${token.length}, Exported HTML=${(
      exported.length / 1024
    ).toFixed(1)} KB`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
