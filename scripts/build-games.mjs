/**
 * Builds the game catalog and individual game pages from games/games.json.
 *
 * Sources of truth:
 *   games/games.json          — game metadata and copy
 *   articles/articles.json    — titles for related devlog cards
 *
 * Generated:
 *   games/index.html
 *   games/<slug>/index.html
 *   index.html                — cards between <!-- GAMES:START --> / <!-- GAMES:END -->
 *   sitemap.xml               — URLs between <!-- GAMES:START --> / <!-- GAMES:END -->
 *
 * Usage: node scripts/build-games.mjs
 */

import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { constants } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');

const catalog = JSON.parse(await readFile(join(root, 'games/games.json'), 'utf8'));
const articles = JSON.parse(await readFile(join(root, 'articles/articles.json'), 'utf8'));
const games = catalog.games;
const SITE = catalog.site.replace(/\/$/, '');
const ITCH_COLOR = catalog.itchColor || '07090e';

/* ------------------------------------------------------------------------ */
/* Helpers                                                                  */
/* ------------------------------------------------------------------------ */

const esc = (value) => String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');

const attrUrl = (value) => esc(String(value ?? '').replace(/ /g, '%20'));

const jsonLd = (data) => JSON.stringify(data, null, 2).replace(/</g, '\\u003c');

const formatDate = (iso) => {
    if (!iso) return '';
    const date = new Date(`${iso}T00:00:00Z`);
    if (Number.isNaN(date.getTime())) return iso;
    return new Intl.DateTimeFormat('ru-RU', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC'
    }).format(date).replace(/\s*г\.$/, '');
};

const icons = {
    play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>',
    googlePlay: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.609 1.814L13.792 12 3.61 22.186a2.372 2.372 0 0 1-.61-1.616V3.43c0-.64.225-1.229.609-1.616zM15.206 13.414l2.766-2.766a1.18 1.18 0 0 1 1.67 0l2.744 2.744a1.18 1.18 0 0 1 0 1.67l-2.744 2.744a1.18 1.18 0 0 1-1.67 0l-2.766-2.766zM4.743 0.68L14.73 10.667l-2.35 2.35L1.758 2.395A2.378 2.378 0 0 1 4.743.68zM4.743 23.32a2.378 2.378 0 0 1-2.985-1.715l10.622-10.622 2.35 2.35L4.743 23.32z"/></svg>',
    itch: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.13 4.63c-1.36 1.44-2.1 3.2-2.1 4.62 0 1.5.98 2.7 2.2 2.7 1.23 0 2.2-1.2 2.2-2.7 0 1.5.98 2.7 2.2 2.7 1.24 0 2.2-1.2 2.2-2.7 0 1.5 1 2.7 2.24 2.7 1.24 0 2.24-1.2 2.24-2.7 0 1.5.97 2.7 2.2 2.7 1.22 0 2.2-1.2 2.2-2.7 0 1.5.98 2.7 2.2 2.7 1.22 0 2.2-1.2 2.2-2.7 0-1.42-.74-3.18-2.1-4.62C19.6 1.07 12.93 1 12 1s-7.6.07-8.87 3.63zM4.3 13.35c0 5.02 1.05 9.3 7.7 9.3s7.7-4.28 7.7-9.3c0 1.5-1 2.7-2.24 2.7-1.24 0-2.24-1.2-2.24-2.7 0 1.5-.97 2.7-2.2 2.7-1.22 0-2.2-1.2-2.2-2.7 0 1.5-1 2.7-2.24 2.7-1.24 0-2.24-1.2-2.24-2.7 0 1.5-1 2.7-2.24 2.7-1.24 0-2.2-1.2-2.2-2.7z"/></svg>',
    shield: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-5.45 9-12V5l-9-4zm0 10.99h7c-.53 4.12-3.28 7.79-7 8.94V12H5V6.3l7-3.11v8.8z"/></svg>',
    globe: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-1 17.93c-3.95-.49-7-3.85-7-7.93 0-.62.08-1.21.21-1.79L9 15v1c0 1.1.9 2 2 2v1.93zm6.9-2.54A1.99 1.99 0 0 0 16 16h-1v-3c0-.55-.45-1-1-1H8v-2h2c.55 0 1-.45 1-1V7h2c1.1 0 2-.9 2-2v-.41c2.93 1.19 5 4.06 5 7.41 0 1.79-.6 3.44-1.6 4.77z"/></svg>',
    arrowLeft: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 11H7.83l5.59-5.59L12 4l-8 8 8 8 1.41-1.41L7.83 13H20v-2z"/></svg>',
    arrowRight: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 4l-1.41 1.41L16.17 11H4v2h12.17l-5.58 5.59L12 20l8-8z"/></svg>',
    telegram: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm4.64 6.8c-.15 1.58-.8 5.42-1.13 7.19-.14.75-.42 1-.68 1.03-.58.05-1.02-.38-1.58-.75-.88-.58-1.38-.94-2.23-1.5-.99-.65-.35-1.01.22-1.59.15-.15 2.71-2.48 2.76-2.69a.2.2 0 00-.05-.18c-.06-.05-.14-.03-.21-.02-.09.02-1.49.95-4.22 2.79-.4.27-.76.41-1.08.4-.36-.01-1.04-.2-1.55-.37-.63-.2-1.12-.31-1.08-.66.02-.18.27-.36.74-.55 2.92-1.27 4.86-2.11 5.83-2.51 2.78-1.16 3.35-1.36 3.73-1.36.08 0 .27.02.39.12.1.08.13.19.14.27-.01.06.01.24 0 .37z"/></svg>'
};

const fontLinks = `    <link rel="preconnect" href="https://fonts.googleapis.com">
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
    <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;600;700&family=Space+Grotesk:wght@500;600;700&display=swap" rel="stylesheet">`;

/* ------------------------------------------------------------------------ */
/* Shared chrome                                                            */
/* ------------------------------------------------------------------------ */

function head({ title, description, canonical, keywords, ogImage, type = 'website', structuredData, base }) {
    return `<!DOCTYPE html>
<html lang="ru">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="theme-color" content="#07090e">
    <link rel="icon" href="${base}images/favicon.svg" type="image/svg+xml">
    <link rel="icon" href="${base}favicon.ico" sizes="any">
    <title>${esc(title)}</title>
    <meta name="description" content="${esc(description)}">
    ${keywords ? `<meta name="keywords" content="${esc(keywords)}">` : ''}
    <meta name="author" content="Alexander Gellert">
    <link rel="canonical" href="${canonical}">
${fontLinks}

    <!-- Open Graph / Facebook / Telegram -->
    <meta property="og:type" content="${type}">
    <meta property="og:site_name" content="Alexander Gellert — Games">
    <meta property="og:url" content="${canonical}">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(description)}">
    <meta property="og:image" content="${ogImage}">
    <meta property="og:locale" content="ru_RU">

    <!-- Twitter Cards -->
    <meta name="twitter:card" content="summary_large_image">
    <meta name="twitter:title" content="${esc(title)}">
    <meta name="twitter:description" content="${esc(description)}">
    <meta name="twitter:image" content="${ogImage}">

    ${structuredData ? `<!-- Structured Data (JSON-LD) -->\n    <script type="application/ld+json">\n${structuredData}\n    </script>` : ''}

    <link rel="stylesheet" href="${base}style.css">
    <script>
        document.documentElement.classList.add('js');
        window.setTimeout(function () {
            if (!window.__UI_MOTION_BOOTED__) document.documentElement.classList.remove('js');
        }, 3000);
    </script>
</head>`;
}

function nav(base) {
    return `<div class="scroll-progress"><div class="scroll-progress__bar"></div></div>

<!-- Navigation Bar -->
<nav class="top-nav">
    <div class="nav-container">
        <a href="${base}" class="nav-brand">
            <span class="nav-avatar-mini">AG</span>
            <span>Alexander Gellert</span>
        </a>
        <button class="nav-menu-btn" type="button" aria-label="Открыть меню" aria-expanded="false">
            <span></span><span></span><span></span>
        </button>
        <div class="nav-links">
            <a href="${base}games/" class="nav-link active">Игры</a>
            <a href="${base}blog/" class="nav-link">Блог</a>
            <a href="${base}trends/" class="nav-link">Рынок</a>
            <a href="https://t.me/tiny_game" target="_blank" rel="noopener" class="nav-tg-btn">
                ${icons.telegram}
                @tiny_game
            </a>
        </div>
    </div>
</nav>`;
}

function footer(base) {
    return `<footer>
        <div class="footer-nav">
            <a href="${base}games/">Игры</a>
            <a href="${base}blog/">Блог</a>
            <a href="${base}trends/">Рынок</a>
            <a href="${base}privacy/">Privacy</a>
            <a href="https://t.me/tiny_game" target="_blank" rel="noopener" class="footer-tg-link">
                ${icons.telegram}
                Telegram @tiny_game
            </a>
            <a href="mailto:oblistud@gmail.com">Контакты</a>
        </div>
        <div class="footer-bottom">
            © 2026 Alexander Gellert. Tiny Heart Studios. All rights reserved.<br>
            <a href="${base}privacy/">Privacy</a> •
            <a href="${base}privacy/smash-arena/">Smash Arena</a> •
            <a href="${base}privacy/numbert/">Numbert</a> •
            <a href="${base}privacy/ragdoll-destruction/">Ragdoll</a> •
            <a href="${base}privacy/master-of-3-tiles/">Master of 3 Tiles</a> •
            <a href="${base}privacy/perimeter/">Perimeter</a> •
            <a href="${base}privacy/mine-kart/">Mine Kart</a> •
            <a href="${base}privacy/imperium/">Imperium</a> •
            <a href="${base}app-ads.txt">app-ads.txt</a>
        </div>
    </footer>`;
}

const pageScripts = (base) => `<script src="${base}js/game-player.js"></script>
<script src="${base}js/main.js"></script>`;

function canonicalFor(slug) {
    return `${SITE}/games/${slug}/`;
}

function gamePlatformLabel(game) {
    return game.kind === 'web' ? 'Браузер + Android' : 'Android';
}

/* ------------------------------------------------------------------------ */
/* Cards                                                                    */
/* ------------------------------------------------------------------------ */

function gameCard(game, base) {
    const isWeb = game.kind === 'web';
    return `<a class="card game-card${isWeb ? ' game-card--playable' : ''}" href="${base}games/${game.slug}/" data-reveal>
                    <div class="game-card-top">
                        <img src="${base}${game.icon}" alt="${esc(game.title)} — иконка" class="game-icon" loading="lazy" decoding="async" width="64" height="64">
                        <div class="game-info">
                            <h3 class="game-title">${esc(game.title)}</h3>
                            <div class="tags-row">
                                ${game.tags.slice(0, 3).map((tag) => `<span class="tag${tag === game.tags[0] ? ' tag-highlight' : ''}">${esc(tag)}</span>`).join('\n                                ')}
                            </div>
                        </div>
                    </div>
                    <p class="game-desc">${esc(game.short)}</p>
                    <div class="game-card-footer">
                        <span class="game-card-platform">${isWeb ? '<span class="game-card-live"></span>Играть в браузере' : 'Android'}</span>
                        <span class="game-card-cta">Открыть ${icons.arrowRight}</span>
                    </div>
                </a>`;
}

function archiveCard(base) {
    return `<a class="card game-card game-card--all" href="${base}games/" data-reveal>
                    <div class="game-card-top">
                        <span class="game-icon game-icon--glyph" aria-hidden="true">▦</span>
                        <div class="game-info">
                            <h3 class="game-title">Каталог игр</h3>
                            <div class="tags-row">
                                <span class="tag tag-highlight">Все проекты</span>
                                <span class="tag">Web &amp; Android</span>
                            </div>
                        </div>
                    </div>
                    <p class="game-desc">Все игры Tiny Heart Studios в одном месте: веб-версии, мобильные релизы и ссылки на описания.</p>
                    <div class="game-card-footer">
                        <span class="game-card-platform">${games.length} проектов</span>
                        <span class="game-card-cta">Открыть каталог ${icons.arrowRight}</span>
                    </div>
                </a>`;
}

function articleCard(article, base) {
    const catClass = {
        devlog: 'cat-devlog',
        'how-to': 'cat-how-to',
        assets: 'cat-assets',
        analytics: 'cat-analytics'
    }[article.category] || 'cat-devlog';
    return `<a class="card blog-card" href="${base}blog/#${article.slug || article.id}">
                    <div>
                        <div class="blog-meta-top">
                            <span class="category-badge ${catClass}">${esc(article.categoryTitle || article.category)}</span>
                            <span class="read-time">${esc(article.readTime || '')}</span>
                        </div>
                        <h3 class="blog-card-title">${esc(article.title)}</h3>
                        <p class="blog-card-desc">${esc(article.excerpt)}</p>
                    </div>
                    <div>
                        <div class="blog-footer-row">
                            <span class="blog-date">${esc(article.date)}</span>
                            <span class="blog-read-link">Читать →</span>
                        </div>
                    </div>
                </a>`;
}

/* ------------------------------------------------------------------------ */
/* Game page                                                                */
/* ------------------------------------------------------------------------ */

function actionButtons(game, base) {
    const buttons = [];
    const playHref = game.links?.itch || game.links?.googlePlay;

    if (game.kind === 'web') {
        buttons.push(`<a class="btn btn-primary" href="#play">${icons.play} Играть в браузере</a>`);
    } else if (game.links?.googlePlay) {
        buttons.push(`<a class="btn btn-primary" href="${esc(game.links.googlePlay)}" target="_blank" rel="noopener">${icons.googlePlay} Google Play</a>`);
    }

    if (game.links?.googlePlay && game.kind === 'web') {
        buttons.push(`<a class="btn btn-outline" href="${esc(game.links.googlePlay)}" target="_blank" rel="noopener">${icons.googlePlay} Android</a>`);
    }
    if (game.links?.itch) {
        buttons.push(`<a class="btn btn-outline" href="${esc(game.links.itch)}" target="_blank" rel="noopener">${icons.itch} itch.io</a>`);
    }
    if (game.links?.privacy) {
        buttons.push(`<a class="btn btn-outline" href="${base}${game.links.privacy}">${icons.shield} Privacy</a>`);
    }
    if (!buttons.length && playHref) {
        buttons.push(`<a class="btn" href="${esc(playHref)}" target="_blank" rel="noopener">${icons.globe} Открыть</a>`);
    }
    return buttons.join('\n                        ');
}

function playerSection(game, base) {
    if (game.kind !== 'web' || !game.web?.embed) return '';
    const cover = game.cover || game.icon;
    return `<section class="game-play" id="play" data-reveal>
                <div class="game-player" data-game-embed="${esc(game.web.embed)}" data-game-title="${esc(game.title)}">
                    <img class="game-player-poster" src="${base}${cover}" alt="${esc(game.title)} — обложка" loading="lazy" decoding="async">
                    <div class="game-player-overlay">
                        <span class="game-player-kicker">${esc(game.engine || 'HTML5')} · работает в браузере</span>
                        <button class="game-player-start" type="button">
                            <span class="game-player-play">${icons.play}</span>
                            <span>Играть сейчас</span>
                        </button>
                        <span class="game-player-hint">Игра загрузится с itch.io прямо на этой странице</span>
                    </div>
                    <button class="game-player-fullscreen" type="button" aria-label="На весь экран" title="На весь экран">
                        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 14H5v5h5v-2H7v-3zm-2-4h2V7h3V5H5v5zm12 7h-3v2h5v-5h-2v3zM14 5v2h3v3h2V5h-5z"/></svg>
                    </button>
                </div>
                <div class="game-play-note">
                    <span>${game.web.note || 'Игра встроена с itch.io.'} Лучше всего — в горизонтальной ориентации.</span>
                    <a href="${esc(game.links.itch || game.web.embed)}" target="_blank" rel="noopener">Открыть на itch.io ↗</a>
                </div>
            </section>`;
}

function relatedArticlesSection(game, base, nextNum) {
    if (!game.relatedArticles?.length) return '';
    const items = game.relatedArticles
        .map((id) => articles.find((article) => article.id === id || article.slug === id))
        .filter(Boolean);
    if (!items.length) return '';
    return `<section class="game-block">
                <h2 class="game-block-title"><span class="game-block-num">${nextNum()} //</span> В блоге разработчика</h2>
                <div class="blog-grid game-related-grid">
                    ${items.map((article) => articleCard(article, base)).join('\n                    ')}
                </div>
            </section>`;
}

function infoRows(game) {
    const rows = [
        ['Движок', game.engine],
        ['Жанр', game.genre],
        ['Платформы', game.kind === 'web' ? 'Браузер, Android' : 'Android'],
        ['Режим', game.players],
        ['Цена', game.price],
        ['Статус', game.status],
        ['Релиз', game.releaseDate ? formatDate(game.releaseDate) : '']
    ].filter(([, value]) => value);
    return rows.map(([label, value]) => `<div class="game-info-row"><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`).join('\n                        ');
}

function sidebarLinks(game, base) {
    const links = [];
    if (game.kind === 'web') links.push(`<a class="sidebar-link" href="#play">${icons.play} Играть в браузере</a>`);
    if (game.links?.googlePlay) links.push(`<a class="sidebar-link" href="${esc(game.links.googlePlay)}" target="_blank" rel="noopener">${icons.googlePlay} Google Play</a>`);
    if (game.links?.itch) links.push(`<a class="sidebar-link" href="${esc(game.links.itch)}" target="_blank" rel="noopener">${icons.itch} Страница на itch.io</a>`);
    if (game.links?.privacy) links.push(`<a class="sidebar-link" href="${base}${game.links.privacy}">${icons.shield} Политика конфиденциальности</a>`);
    return links.join('\n                        ');
}

function otherGamesSection(game, base, nextNum) {
    const others = games.filter((item) => item.slug !== game.slug).slice(0, 3);
    if (!others.length) return '';
    return `<section class="game-block">
                <div class="section-header game-block-header">
                    <h2 class="game-block-title"><span class="game-block-num">${nextNum()} //</span> Другие игры</h2>
                    <a href="${base}games/" class="section-header-link">Все игры →</a>
                </div>
                <div class="games-grid">
                    ${others.map((item) => gameCard(item, base)).join('\n                    ')}
                </div>
            </section>`;
}

function gamePage(game) {
    const base = '../../';
    const canonical = canonicalFor(game.slug);
    const cover = game.cover || game.icon;
    const ogImage = `${SITE}/${cover}`;
    const isWeb = game.kind === 'web';

    const structuredData = jsonLd({
        '@context': 'https://schema.org',
        '@type': 'VideoGame',
        name: game.title,
        description: game.seo.description,
        url: canonical,
        image: ogImage,
        genre: game.genre,
        gamePlatform: isWeb ? ['Web browser', 'Android'] : ['Android'],
        operatingSystem: isWeb ? 'Web browser, Android' : 'Android',
        applicationCategory: 'GameApplication',
        author: {
            '@type': 'Person',
            name: 'Alexander Gellert',
            url: `${SITE}/`
        },
        publisher: {
            '@type': 'Organization',
            name: 'Tiny Heart Studios',
            url: `${SITE}/`
        },
        offers: {
            '@type': 'Offer',
            price: '0',
            priceCurrency: 'USD',
            availability: 'https://schema.org/InStock'
        },
        ...(game.releaseDate ? { datePublished: game.releaseDate } : {}),
        ...(game.screenshots?.length ? { screenshot: game.screenshots.map((shot) => `${SITE}/${shot.src}`) } : {})
    });

    let blockIndex = 0;
    const blockNum = () => String(++blockIndex).padStart(2, '0');

    const about = `<section class="game-block">
                <h2 class="game-block-title"><span class="game-block-num">${blockNum()} //</span> Об игре</h2>
                <div class="game-description">
                    ${game.description.map((paragraph) => `<p>${esc(paragraph)}</p>`).join('\n                    ')}
                </div>
            </section>`;

    const features = game.features?.length ? `<section class="game-block">
                <h2 class="game-block-title"><span class="game-block-num">${blockNum()} //</span> Что внутри</h2>
                <div class="game-features">
                    ${game.features.map((feature, index) => `<div class="game-feature">
                        <span class="game-feature-num">${String(index + 1).padStart(2, '0')}</span>
                        <div>
                            <h3>${esc(feature.title)}</h3>
                            <p>${esc(feature.text)}</p>
                        </div>
                    </div>`).join('\n                    ')}
                </div>
            </section>` : '';

    const screenshots = game.screenshots?.length ? `<section class="game-block">
                <h2 class="game-block-title"><span class="game-block-num">${blockNum()} //</span> Скриншоты</h2>
                <div class="game-screenshots">
                    ${game.screenshots.map((shot, index) => `<a class="game-shot${index === 0 ? ' game-shot--wide' : ''}" href="${base}${shot.src}" target="_blank" rel="noopener">
                        <img src="${base}${shot.src}" alt="${esc(shot.alt)}" loading="lazy" decoding="async" width="1280" height="720">
                    </a>`).join('\n                    ')}
                </div>
            </section>` : '';

    const controls = game.controls?.length ? `<section class="game-block">
                <h2 class="game-block-title"><span class="game-block-num">${blockNum()} //</span> Как играть</h2>
                <ul class="game-controls">
                    ${game.controls.map((line) => `<li>${esc(line)}</li>`).join('\n                    ')}
                </ul>
            </section>` : '';

    const related = relatedArticlesSection(game, base, blockNum);
    const otherGames = otherGamesSection(game, base, blockNum);

    const heroStatus = isWeb
        ? '<span class="game-hero-live"><span class="game-card-live"></span>Можно играть прямо здесь</span>'
        : `<span>${esc(game.statusLabel || 'Android')}</span>`;

    return `${head({
        title: game.seo.title,
        description: game.seo.description,
        keywords: game.seo.keywords,
        canonical,
        ogImage,
        type: 'article',
        structuredData,
        base
    })}
<body>

${nav(base)}

<div class="container">

<main>
    <nav class="breadcrumbs" aria-label="Хлебные крошки">
        <a href="${base}">Главная</a>
        <span class="breadcrumbs-sep">/</span>
        <a href="${base}games/">Игры</a>
        <span class="breadcrumbs-sep">/</span>
        <span aria-current="page">${esc(game.title)}</span>
    </nav>

    <section class="game-hero" style="--game-cover: url('${base}${cover}'); --game-accent: ${esc(game.accent || '#38bdf8')};" data-reveal>
        <div class="game-hero-inner">
            <img class="game-hero-icon" src="${base}${game.icon}" alt="${esc(game.title)} — иконка" width="112" height="112" decoding="async">
            <div class="game-hero-body">
                <div class="game-hero-eyebrow">
                    ${heroStatus}
                    <span class="game-hero-dot">•</span>
                    <span>${esc(gamePlatformLabel(game))}</span>
                </div>
                <h1 class="game-hero-title">${esc(game.title)}</h1>
                <p class="game-hero-tagline">${esc(game.tagline)}</p>
                <div class="game-hero-tags">
                    ${game.tags.map((tag, index) => `<span class="tag${index === 0 ? ' tag-highlight' : ''}">${esc(tag)}</span>`).join('\n                    ')}
                </div>
                <div class="links-row game-hero-actions">
                        ${actionButtons(game, base)}
                </div>
            </div>
        </div>
    </section>

    ${playerSection(game, base)}

    <div class="game-layout">
        <div class="game-main">
            ${about}

            ${features}
            ${screenshots}
            ${controls}
            ${related}
        </div>

        <aside class="game-sidebar">
            <div class="card game-sidebar-card">
                <h2 class="game-sidebar-title">Детали</h2>
                <dl class="game-info-list">
                        ${infoRows(game)}
                </dl>
            </div>
            <div class="card game-sidebar-card game-sidebar-links">
                <h2 class="game-sidebar-title">Ссылки</h2>
                        ${sidebarLinks(game, base)}
            </div>
            <div class="card game-sidebar-card game-sidebar-tg">
                <h2 class="game-sidebar-title">Девлог</h2>
                <p>Разборы механик, шейдеры и цифры релизов — в канале @tiny_game.</p>
                <a class="btn btn-telegram" href="https://t.me/tiny_game" target="_blank" rel="noopener">${icons.telegram} Подписаться</a>
            </div>
        </aside>
    </div>

    ${otherGames}

</main>

${footer(base)}

</div>

${pageScripts(base)}

</body>
</html>
`;
}

/* ------------------------------------------------------------------------ */
/* Games index                                                              */
/* ------------------------------------------------------------------------ */

function gamesIndexPage() {
    const base = '../';
    const canonical = `${SITE}/games/`;
    const featured = games.find((game) => game.kind === 'web') || games[0];
    const structuredData = jsonLd({
        '@context': 'https://schema.org',
        '@type': 'ItemList',
        name: 'Игры Tiny Heart Studios',
        url: canonical,
        itemListElement: games.map((game, index) => ({
            '@type': 'ListItem',
            position: index + 1,
            url: `${SITE}/games/${game.slug}/`,
            name: game.title
        }))
    });

    return `${head({
        title: 'Игры Tiny Heart Studios — веб-игры и Android | Alexander Gellert',
        description: 'Каталог игр Alexander Gellert (Tiny Heart Studios): The Great Potato War, Smash Arena, Numbert, Ragdoll Destruction, Master of 3 Tiles, Perimeter Survival и Mine Kart.',
        keywords: 'игры, веб-игры, HTML5, Defold, Unity, Android, Tiny Heart Studios, Alexander Gellert, The Great Potato War',
        canonical,
        ogImage: `${SITE}/${featured.cover || featured.icon}`,
        structuredData,
        base
    })}
<body>

${nav(base)}

<div class="container">

    <header data-reveal>
        <div class="status-pill">
            <span class="status-dot"></span>
            Tiny Heart Studios • Games
        </div>
        <h1>Игры</h1>
        <p class="subtitle">
            Мобильные релизы и браузерные эксперименты: пошаговая артиллерия, PvP-арены, головоломки и физические песочницы.
            У каждой игры — описание, детали и ссылки, а веб-версии запускаются прямо на странице.
        </p>

        <div class="tg-hero-banner">
            <div class="tg-hero-left">
                <div class="tg-hero-icon">${icons.telegram}</div>
                <div>
                    <div class="tg-hero-title">
                        Дневник разработки
                        <span class="tg-hero-badge">t.me/tiny_game</span>
                    </div>
                    <div class="tg-hero-desc">
                        Разборы механик, сетевого кода и релизов — с цифрами и кодом.
                    </div>
                </div>
            </div>
            <a href="https://t.me/tiny_game" target="_blank" rel="noopener" class="tg-hero-btn">
                Подписаться →
            </a>
        </div>
    </header>

    <main>
    <a class="playable-feature" href="${base}games/${featured.slug}/" data-reveal>
        <img class="playable-feature-cover" src="${base}${featured.cover || featured.icon}" alt="${esc(featured.title)}" loading="lazy" decoding="async">
        <div class="playable-feature-body">
            <span class="game-card-live-label"><span class="game-card-live"></span>Играбельно в браузере</span>
            <h2>${esc(featured.title)}</h2>
            <p>${esc(featured.short)}</p>
            <span class="btn btn-primary">${icons.play} Играть и смотреть описание</span>
        </div>
    </a>

    <div class="section-header" data-reveal>
        <h2 class="section-title">
            <span class="sec-num">01 //</span> Все проекты
        </h2>
        <span class="section-header-link">${games.length} игр</span>
    </div>

    <div class="games-grid">
        ${games.map((game) => gameCard(game, base)).join('\n        ')}
    </div>

    <section id="contact">
        <div class="section-header" data-reveal>
            <h2 class="section-title"><span class="sec-num">02 //</span> Связь</h2>
        </div>
        <div class="card">
            <p class="game-desc" style="margin-bottom: 16px;">
                Вопросы по играм, портированию на веб или сотрудничеству — пишите на почту или в Telegram.
            </p>
            <div class="links-row">
                <a href="mailto:oblistud@gmail.com" class="btn">oblistud@gmail.com</a>
                <a href="https://t.me/tiny_game" class="btn btn-telegram" target="_blank" rel="noopener">${icons.telegram} @tiny_game</a>
            </div>
        </div>
    </section>
    </main>

${footer(base)}

</div>

${pageScripts(base)}

</body>
</html>
`;
}

/* ------------------------------------------------------------------------ */
/* Homepage + sitemap injection                                             */
/* ------------------------------------------------------------------------ */

async function injectHomepage() {
    const file = join(root, 'index.html');
    const html = await readFile(file, 'utf8');
    const start = '<!-- GAMES:START -->';
    const end = '<!-- GAMES:END -->';
    const startIndex = html.indexOf(start);
    const endIndex = html.indexOf(end);
    if (startIndex === -1 || endIndex === -1 || endIndex < startIndex) {
        throw new Error('index.html is missing the <!-- GAMES:START --> / <!-- GAMES:END --> markers');
    }
    const cards = games.map((game) => gameCard(game, '')).join('\n\n                ');
    const block = `${start}\n\n                ${cards}\n\n                ${archiveCard('')}\n\n                ${end}`;
    const output = html.slice(0, startIndex) + block + html.slice(endIndex + end.length);
    await writeFile(file, output);
}

async function injectSitemap() {
    const file = join(root, 'sitemap.xml');
    const xml = await readFile(file, 'utf8');
    const start = '<!-- GAMES:START -->';
    const end = '<!-- GAMES:END -->';
    const startIndex = xml.indexOf(start);
    const endIndex = xml.indexOf(end);
    if (startIndex === -1 || endIndex === -1 || endIndex < startIndex) {
        console.warn('sitemap.xml has no game markers — skipped');
        return;
    }
    const entries = [`    <url>
        <loc>${SITE}/games/</loc>
        <changefreq>weekly</changefreq>
        <priority>0.9</priority>
    </url>`].concat(games.map((game) => `    <url>
        <loc>${canonicalFor(game.slug)}</loc>
        <changefreq>monthly</changefreq>
        <priority>${game.kind === 'web' ? '0.8' : '0.7'}</priority>
    </url>`));
    const block = `${start}\n${entries.join('\n')}\n${end}`;
    const output = xml.slice(0, startIndex) + block + xml.slice(endIndex + end.length);
    await writeFile(file, output);
}

/* ------------------------------------------------------------------------ */
/* Validation                                                               */
/* ------------------------------------------------------------------------ */

const problems = [];
const seen = new Set();

for (const game of games) {
    if (!game.slug || seen.has(game.slug)) problems.push(`duplicate or empty slug: ${game.slug}`);
    seen.add(game.slug);
    for (const field of ['title', 'tagline', 'short', 'icon', 'kind']) {
        if (!game[field]) problems.push(`${game.slug}: missing "${field}"`);
    }
    if (!['web', 'android'].includes(game.kind)) problems.push(`${game.slug}: unknown kind "${game.kind}"`);
    for (const asset of [game.icon, game.cover, ...(game.screenshots || []).map((shot) => shot.src)].filter(Boolean)) {
        try {
            await access(join(root, asset), constants.R_OK);
        } catch {
            problems.push(`${game.slug}: missing asset ${asset}`);
        }
    }
    if (game.kind === 'web' && !game.web?.embed) problems.push(`${game.slug}: web game without web.embed`);
    if (!game.web?.embed) continue;
    if (!/^https:\/\/itch\.io\/embed-upload\/\d+\?color=[0-9a-f]{6}$/i.test(game.web.embed)) {
        problems.push(`${game.slug}: unexpected embed URL ${game.web.embed}`);
    }
}

if (problems.length) {
    console.error('Game data problems:');
    for (const problem of problems) console.error(`  • ${problem}`);
    process.exitCode = 1;
}

/* ------------------------------------------------------------------------ */
/* Write                                                                    */
/* ------------------------------------------------------------------------ */

for (const game of games) {
    const dir = join(root, 'games', game.slug);
    await mkdir(dir, { recursive: true });
    await writeFile(join(dir, 'index.html'), gamePage(game));
}

await mkdir(join(root, 'games'), { recursive: true });
await writeFile(join(root, 'games/index.html'), gamesIndexPage());
await injectHomepage();
await injectSitemap();

const webGames = games.filter((game) => game.kind === 'web').length;
console.log(`Built ${games.length} game pages (${webGames} playable in browser) + catalog.`);
console.log(`itch embed color: #${ITCH_COLOR}`);
