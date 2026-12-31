(() => {
    const byId = id => document.getElementById(id);
    const units = ['days', 'hours', 'minutes', 'seconds'].map(byId);
    const fx = window.fireworks;
    const pop = byId('pop');
    const track = (name, params) => window.gtag?.('event', name, params);
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const greetings = ['Happy New Year!', 'שנה חדשה שמחה!', '¡Feliz Año Nuevo!', 'Bonne Année !',
        'Frohes Neues Jahr!', 'С Новым Годом!', 'Sana Hilwa!', 'Welcome to', 'Cheers to', 'Here’s to'];
    let celebratingSince = 0;
    let mode;
    let wakeup;
    let fountainTimer;
    let reveal = [];

    let soundOn = true;
    pop.volume = 0.4;
    function playSound() {
        if (!soundOn) return;
        pop.currentTime = 0;
        pop.play().catch(() => {}); // Browser audio policies can block playback.
    }

    let awake = false;
    let screenLock;
    function keepAwake(wanted) {
        if (wanted === awake) return;
        awake = wanted;
        // Browsers can refuse the lock, for example on low battery.
        if (wanted) screenLock = navigator.wakeLock?.request('screen').catch(() => {});
        else screenLock?.then(lock => lock?.release());
    }

    function showTime(seconds) {
        const values = [
            Math.floor(seconds / 86400),
            Math.floor(seconds / 3600) % 24,
            Math.floor(seconds / 60) % 60,
            seconds % 60,
        ];
        units.forEach((element, index) => {
            const text = String(values[index]).padStart(2, '0');
            if (element.textContent !== text) element.textContent = text;
        });
        units[0].classList.toggle('long', values[0] >= 100);
    }

    function showDigit(seconds) {
        const digit = byId('digit');
        if (digit.textContent === String(seconds)) return;
        digit.textContent = seconds;
        if (!reduced.matches) {
            digit.animate([
                { transform: 'scale(.76)', opacity: .6 },
                { transform: 'scale(1.08)', offset: .5 },
                { transform: 'scale(1)', opacity: 1 },
            ], { duration: 500, easing: 'ease-out' });
            fx.burst(innerWidth * (seconds % 2 ? .78 : .22), innerHeight * .36);
        }
        playSound();
    }

    function celebrate() {
        fx.show();
        playSound();
        if (reduced.matches) return;
        for (const [key, fountain] of Object.entries(fountains)) {
            fx.fountain('midnight' + key, () => nozzle(fountain));
        }
        fountainTimer = setTimeout(() => {
            for (const key of Object.keys(fountains)) fx.stopFountain('midnight' + key);
        }, 4200);
        const year = byId('year');
        fx.writeYear(year.textContent, year);
        const fade = [{ opacity: 0 }, { opacity: 1 }];
        const timing = { duration: 650, delay: 1750, fill: 'backwards' };
        reveal = [
            year.animate(fade, timing),
            year.parentNode.animate(fade, { ...timing, pseudoElement: '::before' }),
        ];
    }

    function setStage(next, year, now) {
        clearTimeout(fountainTimer);
        const final = next === 'final';
        const party = next === 'party';
        mode = next;
        document.body.dataset.stage = mode;
        if (final) track('final_countdown', { year });
        byId('welcome').hidden = final;
        byId('timer').hidden = party;
        byId('greeting').hidden = !party;
        byId('digit').hidden = !final;
        byId('digit').textContent = '';
        byId('headline').textContent = party ? greetings[0] : 'Counting down to';
        byId('year').textContent = byId('year').parentNode.dataset.year = year;
        byId('target').dateTime = year + '-01-01T00:00';
        byId('date').textContent = 'January 1, ' + year;
        document.title = party ? 'Happy New Year! ' + year : 'Countdown to ' + year;

        byId('target').hidden = final;
        reveal.forEach(animation => animation.cancel());
        if (party) {
            celebratingSince = now;
            byId('announcement').textContent = 'Happy New Year! ' + year;
            // Returning within a minute still plays the show. Later, only the greeting appears.
            if (now - new Date(year, 0, 1).getTime() < 60000) {
                track('midnight', { year }); // Analytics: who was here as the year turned.
                window.celebrationStats?.();
                celebrate();
            }
        } else {
            byId('announcement').textContent = '';
            fx.clear();
        }
    }

    function update() {
        clearTimeout(wakeup);
        const date = new Date();
        const now = date.getTime();
        // Keep the celebration on screen throughout January 1, including reloads.
        const newYearsDay = date.getMonth() === 0 && date.getDate() === 1;
        const year = date.getFullYear() + (newYearsDay ? 0 : 1);
        const midnight = new Date(year, 0, 1).getTime();
        const remaining = midnight - now;
        fx.remaining = remaining; // Unlocks more firework kinds as midnight nears.
        const seconds = Math.ceil(remaining / 1000);
        const next = seconds <= 0 ? 'party' : seconds <= 10 ? 'final' : 'counting';
        if (next !== mode || byId('year').textContent !== String(year)) setStage(next, year, now);

        // Keep the screen on from an hour before midnight until an hour after.
        keepAwake(!document.hidden && Math.abs(remaining) <= 3600000);

        if (mode === 'counting') showTime(seconds);
        else if (mode === 'final') showDigit(seconds);
        else if (!reduced.matches) {
            const elapsed = Math.max(0, now - celebratingSince);
            const message = greetings[Math.floor(elapsed / 4000) % greetings.length];
            if (message !== byId('headline').textContent) {
                byId('headline').textContent = message;
                byId('headline').animate([{ opacity: 0 }, { opacity: 1 }], 500);
                const side = Math.random() < .5 ? .2 : .8;
                fx.burst(innerWidth * side, innerHeight * (.18 + Math.random() * .26));
            }
        }
        // Re-read the wall clock on every boundary, even if the tab slept.
        wakeup = setTimeout(update, 1000 - date.getMilliseconds());
    }

    const sky = byId('stars');
    for (let i = 0; i < 52; i++) {
        const star = document.createElement('i');
        star.style.left = Math.random() * 100 + '%';
        star.style.top = Math.random() * 64 + '%';
        star.style.animationDelay = Math.random() * -8 + 's';
        sky.append(star);
    }

    // Glints on the edges of the golden year, shown only in the new year.
    [[7, 24], [24, 80], [33, 18], [47, 72], [57, 22], [73, 84], [80, 20], [95, 27]].forEach(([x, y], index) => {
        const glint = document.createElement('i');
        glint.className = 'glint';
        glint.style.left = x + '%';
        glint.style.top = y + '%';
        glint.style.animationDelay = 2.6 + index * 1.37 % 3.6 + 's';
        byId('year').parentNode.append(glint);
    });

    const hint = byId('hint');
    const tips = [
        hint.textContent,
        'Hold and release when the ring turns pink',
        'Press and hold a fountain by the lake',
        'Double tap for a grand burst',
        'Swipe up to launch a rocket',
        'Draw a circle to make a ring',
        'Hold for three seconds for a heart finale',
    ];
    if (matchMedia('(pointer: coarse)').matches) tips.push('Touch with two fingers', 'Shake your phone for a volley');
    if (matchMedia('(pointer: fine)').matches) tips.push(
        'Hold the right mouse button to spray sparks',
        'Scroll to spin the stars',
        'Hold the left and right arrow keys to light both fountains',
        'Number keys pick a firework',
        'M for sound  ·  F for fullscreen',
    );
    let tipIndex = 0;
    let nextTip;
    function rotateTip() {
        clearTimeout(nextTip);
        hint.textContent = tips[tipIndex++ % tips.length];
        if (!reduced.matches) nextTip = setTimeout(rotateTip, 6500);
    }
    function notify(text) {
        clearTimeout(nextTip);
        hint.textContent = text;
        byId('announcement').textContent = text;
        nextTip = setTimeout(rotateTip, 3500);
    }
    rotateTip();

    const stage = document.querySelector('.stage');
    const welcome = byId('welcome');
    const mountains = byId('landscape');
    const fountains = { ArrowLeft: byId('leftFountain'), ArrowRight: byId('rightFountain') };
    function nozzle(fountain) {
        const rect = fountain.getBoundingClientRect();
        return { x: rect.left + rect.width * .49, y: rect.top + rect.height * .06 };
    }
    function fountainAt(x, y) {
        return Object.values(fountains).find(fountain => {
            const { left, right, top, bottom } = fountain.getBoundingClientRect();
            return x >= left && x <= right && y >= top && y <= bottom;
        });
    }
    let lastSpark = 0;
    let tiltFrame;
    function resetTilt() {
        cancelAnimationFrame(tiltFrame);
        stage.style.removeProperty('transform');
        welcome.classList.remove('tilted');
        welcome.style.removeProperty('transform');
        sky.style.removeProperty('transform');
        mountains.style.removeProperty('transform');
    }
    function hover(event) {
        if (reduced.matches || !event.isPrimary) return;
        const x = event.clientX / innerWidth - .5;
        const y = event.clientY / innerHeight - .5;
        cancelAnimationFrame(tiltFrame);
        tiltFrame = requestAnimationFrame(() => {
            stage.style.transform = `translate(${x * 11}%, ${y * 10}%)`;
            welcome.classList.add('tilted');
            welcome.style.transform = `rotateX(${-y * 26}deg) rotateY(${x * 32}deg)`;
            mountains.style.transform = `translate(${-50 - x * 5}%, ${-y * 5}%) scale(1.055)`;
            sky.style.transform = `translate(${-x * 110}px, ${-y * 75}px)`;
        });
        if (event.timeStamp - lastSpark < 24 || press) return;
        lastSpark = event.timeStamp;
        const spark = document.createElement('i');
        spark.className = 'spark';
        spark.style.left = event.clientX + 'px';
        spark.style.top = event.clientY + 'px';
        document.body.append(spark);
        const drift = (Math.random() - .5) * 32;
        const flight = spark.animate([
            { transform: 'scale(1)', opacity: 1 },
            { transform: `translate(${drift}px, 32px) scale(.1)`, opacity: 0 },
        ], { duration: 400 + Math.random() * 320, easing: 'ease-out' });
        flight.onfinish = () => spark.remove();
    }

    byId('edition').addEventListener('click', () => track('open_edition'));
    byId('garmin').addEventListener('click', () => track('open_garmin'));

    const soundButton = byId('sound');
    function toggleSound() {
        soundOn = !soundOn;
        soundButton.setAttribute('aria-pressed', soundOn);
        track(soundOn ? 'sound_on' : 'sound_off');
        if (soundOn) playSound();
        else pop.pause();
        notify(soundOn ? 'Sound on' : 'Sound muted');
    }
    soundButton.addEventListener('click', event => {
        toggleSound();
        if (event.detail) soundButton.blur(); // After a tap or click, Space launches fireworks again.
    });

    // The share sheet where the browser has one, otherwise copy the link.
    const shareButton = byId('share');
    const link = document.querySelector('link[rel="canonical"]').href + '?ref=share';
    async function share() {
        if (navigator.share) {
            try {
                await navigator.share({ title: document.title, text: 'Count down to midnight with fireworks', url: link });
                track('share', { method: 'sheet' });
                return;
            } catch (error) {
                if (error.name === 'AbortError') return; // The visitor closed the sheet.
            }
        }
        try {
            await navigator.clipboard.writeText(link);
            notify('Link copied');
            track('share', { method: 'copy' });
        } catch {
            notify(link);
        }
    }
    shareButton.addEventListener('click', event => {
        share();
        if (event.detail) shareButton.blur();
    });

    function volley(count, kind) {
        for (let i = 0; i < count; ++i) {
            fx.fire(innerWidth * (.15 + Math.random() * .7), innerHeight * (.14 + Math.random() * .3),
                { kind: kind ?? 'peony', delay: i * 220 });
        }
    }

    // A circle keeps one distance from its middle and goes (nearly) all the way around.
    function circleOf(path) {
        if (path.length < 12) return null;
        const x = path.reduce((sum, p) => sum + p.x, 0) / path.length;
        const y = path.reduce((sum, p) => sum + p.y, 0) / path.length;
        const radii = path.map(p => Math.hypot(p.x - x, p.y - y));
        const radius = radii.reduce((sum, r) => sum + r, 0) / radii.length;
        if (radius < 30 || radii.some(r => Math.abs(r - radius) > radius * .4)) return null;
        let turned = 0;
        for (let i = 1; i < path.length; ++i) {
            const step = Math.atan2(path[i].y - y, path[i].x - x) - Math.atan2(path[i - 1].y - y, path[i - 1].x - x);
            turned += Math.atan2(Math.sin(step), Math.cos(step));
        }
        return Math.abs(turned) > 5.2 ? { x, y, radius } : null;
    }

    let lastTap;
    function finish(x, y, elapsed, start, path, timeStamp) {
        const dx = x - start.x;
        const dy = y - start.y;
        const still = path.every(p => Math.hypot(p.x - start.x, p.y - start.y) < 15);
        const circle = circleOf(path);
        const previous = lastTap;
        lastTap = null;
        if (circle) {
            fx.fire(circle.x, circle.y, { kind: 'ring', radius: circle.radius });
            return track('circle');
        }
        if (elapsed < 350 && dy < -100 && Math.abs(dx) < -dy * .7) {
            fx.fire(x + dx * .5, Math.max(innerHeight * .12, y + dy), { kind: 'peony', delay: 550 });
            return track('rocket');
        }
        if (still && elapsed >= 3000) {
            volley(6, 'heart');
            return track('heart_finale');
        }
        if (still && elapsed < 300) {
            if (previous && timeStamp - previous.timeStamp < 350 && Math.hypot(x - previous.x, y - previous.y) < 40) {
                fx.fire(x, y, { kind: 'double', scale: 1.5 });
                fx.fire(x, y, { kind: 'peony', scale: .9, delay: 180 });
                return track('double_tap');
            }
            lastTap = { x, y, timeStamp };
        }
        fx.burst(x, y, Math.min(1, elapsed / 1250));
        track('firework', { source: 'tap' });
    }

    // A shake sets off a volley. iPhones only report motion after the visitor allows it.
    let lastShake = 0;
    addEventListener('devicemotion', event => {
        const { x, y, z } = event.acceleration ?? {};
        if (Math.hypot(x ?? 0, y ?? 0, z ?? 0) < 18 || event.timeStamp - lastShake < 2000) return;
        lastShake = event.timeStamp;
        volley(5);
        playSound();
        track('shake');
    });
    if (matchMedia('(pointer: coarse)').matches) {
        document.addEventListener('click', () => {
            window.DeviceMotionEvent?.requestPermission?.().catch(() => {});
        }, { once: true });
    }

    // Capture the pointer so dragging across the digits still draws one stroke.
    let press;
    function stopPress() {
        fx.stopFountain('pointer');
        fx.release();
        press = null;
    }
    function stopGestures() {
        stopPress();
        fx.stopFountain('ArrowLeft');
        fx.stopFountain('ArrowRight');
    }

    document.addEventListener('contextmenu', event => event.preventDefault());
    document.addEventListener('pointerdown', event => {
        if (!event.isPrimary && event.pointerType === 'touch' && press?.button === 0) {
            const first = { x: press.x, y: press.y };
            stopPress();
            fx.burst(first.x, first.y, .5);
            fx.burst(event.clientX, event.clientY, .5);
            playSound();
            track('two_fingers');
            return;
        }
        if (!event.isPrimary || ![0, 2].includes(event.button) || event.target.closest('button, a')) return;
        event.preventDefault();
        stopPress();
        const { clientX: x, clientY: y, pointerId, timeStamp, button } = event;
        press = { x, y, pointerId, timeStamp, button, start: { x, y }, path: [{ x, y }] };
        document.body.setPointerCapture(pointerId);
        const fountain = button === 0 && fountainAt(x, y);
        if (fountain) {
            press.fountain = fountain;
            fx.fountain('pointer', () => nozzle(fountain));
            playSound();
            track('fountain', { source: 'tap' });
        } else if (button === 0) {
            fx.charge(x, y);
        } else {
            fx.fountain('pointer', () => press);
            playSound();
            track('fountain', { source: 'right_click' });
        }
    });
    document.addEventListener('pointermove', event => {
        hover(event);
        if (press?.pointerId !== event.pointerId) return;
        press.x = event.clientX;
        press.y = event.clientY;
        if (press.path.length < 600) press.path.push({ x: press.x, y: press.y });
        if (press.button === 0) {
            fx.trace(press.x, press.y);
            if (!press.drawn) track('draw');
            press.drawn = true;
        }
    });
    document.addEventListener('pointerup', event => {
        if (press?.pointerId !== event.pointerId) return;
        const { timeStamp, button, fountain, start, path } = press;
        stopPress();
        if (button !== 0 || fountain) return;
        const { clientX: x, clientY: y } = event;
        const elapsed = event.timeStamp - timeStamp;
        finish(x, y, elapsed, start, path, event.timeStamp);
        playSound();
    });
    document.addEventListener('pointercancel', stopPress);
    document.body.addEventListener('lostpointercapture', stopPress);
    document.documentElement.addEventListener('pointerleave', resetTilt);
    window.addEventListener('blur', () => {
        stopGestures();
        resetTilt();
    });
    document.addEventListener('wheel', event => {
        if (event.ctrlKey || !event.deltaY) return;
        fx.swirl(event.clientX, event.clientY, Math.sign(event.deltaY));
    }, { passive: true });

    document.addEventListener('keydown', async event => {
        if (event.ctrlKey || event.altKey || event.metaKey || event.repeat) return;
        const key = event.code;
        if (key === 'ArrowLeft' || key === 'ArrowRight') {
            event.preventDefault();
            fx.fountain(key, () => nozzle(fountains[key]));
            playSound();
            track('fountain', { source: 'key' });
        } else if (key === 'Space') {
            if (event.target.closest?.('button')) return;
            event.preventDefault();
            fx.burst(innerWidth * (.18 + Math.random() * .64), innerHeight * .3);
            playSound();
            track('firework', { source: 'key' });
        } else if (/^(Digit|Numpad)\d$/.test(key)) {
            const kind = fx.kinds[(Number(key.slice(-1)) + 9) % 10];
            if (!fx.available().includes(kind)) return notify('Unlocks closer to midnight');
            fx.fire(innerWidth * (.18 + Math.random() * .64), innerHeight * .3, { kind });
            playSound();
            track('firework', { source: 'number', kind });
        } else if (key === 'KeyM') {
            toggleSound();
        } else if (key === 'KeyF') {
            track('fullscreen_toggle');
            try {
                if (document.fullscreenElement) await document.exitFullscreen();
                else await document.documentElement.requestFullscreen();
            } catch {
                notify('Fullscreen is unavailable in this browser');
            }
        }
    });
    document.addEventListener('keyup', event => {
        fx.stopFountain(event.code);
    });

    document.addEventListener('visibilitychange', () => {
        if (document.hidden) {
            clearTimeout(wakeup);
            keepAwake(false);
            stopGestures();
            pop.pause();
        } else update();
    });
    window.addEventListener('pageshow', update);
    update();
})();
