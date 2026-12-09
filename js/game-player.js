/**
 * Click-to-load itch.io player.
 * The iframe is attached only after a click, so the game bundle never slows
 * down the first paint of the page. Works without JavaScript: the page still
 * shows the poster and the external itch.io link.
 */
(function () {
    'use strict';

    const players = Array.from(document.querySelectorAll('.game-player[data-game-embed]'));
    if (!players.length) return;

    const ALLOW = [
        'autoplay',
        'fullscreen *',
        'gamepad',
        'gyroscope',
        'accelerometer',
        'camera',
        'microphone',
        'midi',
        'clipboard-write',
        'web-share',
        'xr-spatial-tracking'
    ].join('; ');

    players.forEach((player) => {
        const startButton = player.querySelector('.game-player-start');
        const fullscreenButton = player.querySelector('.game-player-fullscreen');
        const hint = player.querySelector('.game-player-hint');
        const embedUrl = player.getAttribute('data-game-embed');
        if (!startButton || !embedUrl) return;

        let iframe = null;
        let loaded = false;
        let slowTimer = 0;

        const markPlaying = () => {
            loaded = true;
            window.clearTimeout(slowTimer);
            player.classList.remove('is-loading', 'is-slow');
            player.classList.add('is-playing');
        };

        const start = () => {
            if (iframe) return;

            player.classList.add('is-loading');
            iframe = document.createElement('iframe');
            iframe.src = embedUrl;
            iframe.title = `${player.getAttribute('data-game-title') || 'Игра'} — играть в браузере`;
            iframe.setAttribute('allow', ALLOW);
            iframe.setAttribute('allowfullscreen', 'true');
            iframe.setAttribute('frameborder', '0');
            iframe.setAttribute('scrolling', 'no');
            iframe.addEventListener('load', markPlaying);
            player.appendChild(iframe);

            slowTimer = window.setTimeout(() => {
                if (loaded) return;
                player.classList.add('is-slow');
                if (hint) hint.textContent = 'Загрузка идёт дольше обычного. Если игра не появилась — откройте её на itch.io.';
            }, 15000);
        };

        startButton.addEventListener('click', start);

        // Some browsers restore the iframe after a reload; keep the overlay sane.
        const restored = player.querySelector('iframe');
        if (restored) {
            iframe = restored;
            markPlaying();
        }

        if (fullscreenButton) {
            const canFullscreen = document.fullscreenEnabled && player.requestFullscreen;
            if (!canFullscreen) {
                fullscreenButton.hidden = true;
            } else {
                fullscreenButton.addEventListener('click', () => {
                    if (!iframe) return;
                    if (document.fullscreenElement) {
                        document.exitFullscreen().catch(() => {});
                    } else {
                        player.requestFullscreen().catch(() => {});
                    }
                });
                document.addEventListener('fullscreenchange', () => {
                    player.classList.toggle('is-fullscreen', Boolean(document.fullscreenElement));
                });
            }
        }
    });
})();
