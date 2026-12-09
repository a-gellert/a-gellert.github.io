/**
 * Resolves the current itch.io HTML5 upload id for every web game and keeps
 * the playable iframe URL fresh.
 *
 * itch.io's playable embed points at the uploaded build, not the game id:
 *   https://itch.io/embed-upload/<upload_id>?color=<hex>
 * The id changes when a new build zip is uploaded, so this script reads it from
 * the public game page. Run it after an itch.io update, then rebuild pages:
 *
 *   npm run sync-itch            # sync + rebuild
 *   node scripts/sync-itch.mjs   # sync only
 */

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const file = join(root, 'games/games.json');

const data = JSON.parse(await readFile(file, 'utf8'));
const color = data.itchColor || '07090e';
const headers = {
    'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
    accept: 'text/html,application/xhtml+xml'
};

let changed = false;

for (const game of data.games) {
    if (game.kind !== 'web' || !game.links?.itch) continue;
    if (!game.web) game.web = {};

    try {
        const response = await fetch(game.links.itch, { headers });
        if (!response.ok) {
            console.warn(`${game.slug}: itch.io returned HTTP ${response.status}`);
            continue;
        }
        const html = await response.text();
        const match = html.match(/html-classic\.itch\.zone\/html\/(\d+)\//)
            || html.match(/embed-upload\/(\d+)/);
        if (!match) {
            console.warn(`${game.slug}: no HTML5 build found on ${game.links.itch}`);
            continue;
        }
        const embed = `https://itch.io/embed-upload/${match[1]}?color=${color}`;
        if (embed !== game.web.embed) {
            console.log(`${game.slug}: ${game.web.embed || '(none)'} -> ${embed}`);
            game.web.embed = embed;
            changed = true;
        } else {
            console.log(`${game.slug}: up to date (${embed})`);
        }
    } catch (error) {
        console.warn(`${game.slug}: ${error.message}`);
    }
}

if (changed) {
    await writeFile(file, `${JSON.stringify(data, null, 2)}\n`);
    console.log('games/games.json updated. Rebuild pages with: node scripts/build-games.mjs');
} else {
    console.log('All itch.io embeds are up to date.');
}
