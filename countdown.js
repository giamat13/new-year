(() => {
    const byId = id => document.getElementById(id);
    const units = ['days', 'hours', 'minutes', 'seconds'].map(byId);
    const fx = window.fireworks;
    const pop = byId('pop');
    const track = (name, params) => {
        window.gtag?.('event', name, params);
        window.tutorial?.did(name, params);
    };
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const greetings = ['Happy New Year!', 'שנה חדשה שמחה!', '¡Feliz Año Nuevo!', 'Bonne Année !',
        'Frohes Neues Jahr!', 'С Новым Годом!', 'Sana Hilwa!', 'Welcome to', 'Cheers to', 'Here’s to'];
    let celebratingSince = 0;
    let mode;
    let wakeup;
    let fountainTimer;
    let reveal = [];
    let approach;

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
            // Each number slams in, bigger and hotter than the last, and the scene shakes. The camera
            // creeps closer while the lights go down.
            const heat = Math.min(1, (10 - seconds) / 9);
            const second = 1000;
            digit.dataset.heat = seconds > 7 ? 'cold' : seconds > 3 ? 'warm' : 'hot';
            const size = 1 + heat * .3;
            digit.animate([
                { transform: `scale(${size * 3})`, opacity: 0, filter: 'blur(18px)' },
                { transform: `scale(${size * .9})`, opacity: 1, filter: 'blur(0)', offset: .2 },
                { transform: `scale(${size * 1.06})`, offset: .3 },
                { transform: `scale(${size})`, offset: .4 },
                { transform: `scale(${size * (1.04 + heat * .12)})` },
            ], { duration: second, easing: 'ease-out', fill: 'forwards' });
            const jolt = 3 + heat * 13;
            document.querySelector('main').animate(Array.from({ length: 9 }, (_, i) => {
                const left = jolt * (1 - i / 8) ** 2;
                return { transform: `translate(${(Math.random() * 2 - 1) * left}px, ${(i % 2 ? 1 : -1) * left}px)` };
            }), { duration: 420, delay: second * .15 });
            const zoom = left => ({ transform: `translateX(-50%) scale(${1.32 - left * .032})`, opacity: .35 + left * .065 });
            approach?.cancel();
            approach = mountains.animate([zoom(seconds), zoom(seconds - 1)], { duration: second, fill: 'forwards' });
            if (!midnightShow.count(seconds, soundOn, second / 1000)) fx.burst(innerWidth * (seconds % 2 ? .78 : .22), innerHeight * .36);
        }
        playSound();
    }

    // Zero flies at the viewer and is gone. The light and the camera spring back.
    function showZero() {
        const zero = document.createElement('div');
        zero.id = 'zero';
        zero.setAttribute('aria-hidden', 'true');
        zero.append(Object.assign(document.createElement('span'), { textContent: 0 }));
        document.body.append(zero);
        for (const id of ['greeting', 'target']) {
            byId(id).animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, delay: 1000, fill: 'backwards' });
        }
        zero.animate([
            { transform: 'scale(.7)', opacity: 1 }, { transform: 'scale(1.1)', opacity: 1, offset: .35 },
            { transform: 'scale(5)', opacity: 0 },
        ], { duration: 950, easing: 'ease-in' }).onfinish = () => zero.remove();
        mountains.animate([{ transform: 'translateX(-50%) scale(1.32)' }, { transform: 'translateX(-50%)' }],
            { duration: 1600, easing: 'cubic-bezier(.2, .9, .3, 1)' });
    }

    function celebrate() {
        fx.show(reduced.matches || !midnightShow.start(soundOn));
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
        approach?.cancel();
        const afterFinal = mode === 'final';
        const final = next === 'final';
        const party = next === 'party';
        mode = next;
        window.tutorial?.stop();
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
                if (afterFinal && !reduced.matches) showZero();
                celebrate();
            }
        } else {
            byId('announcement').textContent = '';
            midnightShow.stop();
            fx.clear();
        }
    }

    // Where the new year has already arrived, and where it lands next, from east to west.
    const cities = [['Kiribati', 'Pacific/Kiritimati'], ['Auckland', 'Pacific/Auckland'], ['Sydney', 'Australia/Sydney'],
        ['Tokyo', 'Asia/Tokyo'], ['Beijing', 'Asia/Shanghai'], ['Bangkok', 'Asia/Bangkok'], ['Delhi', 'Asia/Kolkata'],
        ['Dubai', 'Asia/Dubai'], ['Jerusalem', 'Asia/Jerusalem'], ['Paris', 'Europe/Paris'], ['London', 'Europe/London'],
        ['Rio', 'America/Sao_Paulo'], ['New York', 'America/New_York'], ['Mexico City', 'America/Mexico_City'],
        ['Los Angeles', 'America/Los_Angeles'], ['Honolulu', 'Pacific/Honolulu']];
    let arrivals;
    let arrivalsYear;

    function midnightIn(timeZone, year) {
        const utc = Date.UTC(year, 0, 1);
        const format = new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23',
            year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' });
        const offset = at => {
            const part = Object.fromEntries(format.formatToParts(at).map(p => [p.type, +p.value]));
            return Date.UTC(part.year, part.month - 1, part.day, part.hour, part.minute) - at;
        };
        return utc - offset(utc - offset(utc));
    }

    function showWorld(year, now) {
        if (arrivalsYear !== year) {
            arrivalsYear = year;
            try {
                arrivals = cities.map(([name, zone]) => ({ name, at: midnightIn(zone, year) })).sort((a, b) => a.at - b.at);
            } catch {
                arrivals = []; // A browser without time zone data.
            }
        }
        const index = arrivals.findIndex(city => city.at > now);
        const next = arrivals[index];
        const line = byId('world');
        // Only on the day itself, while the new year is on its way around.
        line.hidden = mode !== 'counting' || !next || next.at - now > 86400000;
        if (line.hidden) return;
        const left = Math.ceil((next.at - now) / 1000);
        const clock = [left / 3600, left / 60 % 60, left % 60].map(v => String(Math.floor(v)).padStart(2, '0')).join(':');
        const here = index ? 'Already ' + year + ' in ' + arrivals[index - 1].name + ' · ' : '';
        line.textContent = here + next.name + ' in ' + clock;
    }

    function update() {
        clearTimeout(wakeup);
        const date = new Date();
        const now = date.getTime();
        // Keep celebrating the new year all through January, including reloads.
        const january = date.getMonth() === 0;
        const year = date.getFullYear() + (january ? 0 : 1);
        const midnight = new Date(year, 0, 1).getTime();
        const remaining = midnight - now;
        const seconds = Math.ceil(remaining / 1000);
        const next = seconds <= 0 ? 'party' : seconds <= 10 ? 'final' : 'counting';
        if (next !== mode || byId('year').textContent !== String(year)) setStage(next, year, now);

        showWorld(year, now);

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
                if (!midnightShow.running) fx.burst(innerWidth * side, innerHeight * (.18 + Math.random() * .26));
            }
        }
        // Re-read the wall clock on every boundary, even if the tab slept.
        wakeup = setTimeout(update, 1000 - date.getMilliseconds());
    }

    // Installable, and works offline after the first visit.
    if (location.protocol === 'https:') navigator.serviceWorker?.register('sw.js').catch(() => {});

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
        'Press the question mark to learn every trick',
        'Hold and release when the ring turns pink',
        'Press and hold a fountain by the lake',
        'Double tap: a splitting cross',
        'Flick sideways: dandelion seeds',
        'Zigzag: a swarm of fireflies',
        'Swipe down: a meteor',
        'Drag slowly sideways: a golden waterfall',
        'Swipe up: a palm tree',
        'Triple tap: snowfall',
        'Draw a circle: shockwaves',
        'Draw a V: a constellation',
        'Hold for three seconds for a heart finale',
        'Tap the lake for soaring fountains, the top of the sky for falling stars',
    ];
    if (matchMedia('(pointer: coarse)').matches) tips.push('Two fingers: a spinning wheel', 'Shake your phone for a volley');
    if (matchMedia('(pointer: fine)').matches) tips.push(
        'Hold the right mouse button to spray sparks',
        'Scroll to spin the stars',
        'Hold the left and right arrow keys to light both fountains',
        'Number keys pick a firework',
        'Up and down arrows: soaring fountains and falling stars',
        'Shift and click: a spinning wheel',
        'Click the scroll wheel: a vortex',
        'Move the mouse wildly all over for a volley',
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
        midnightShow.sound(soundOn);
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

    // A picture of this visitor's sky: the painting, the lake, their fireworks and the year.
    function skyPicture() {
        const canvas = Object.assign(document.createElement('canvas'), { width: innerWidth, height: innerHeight });
        const context = canvas.getContext('2d');
        context.fillStyle = '#020c29';
        context.fillRect(0, 0, canvas.width, canvas.height);
        for (const layer of document.querySelectorAll('#landscape img:not(.fountain), #lake, #fireworks')) {
            const box = layer.getBoundingClientRect();
            if (!layer.hidden && box.width) context.drawImage(layer, box.left, box.top, box.width, box.height);
        }
        const year = byId('year').textContent;
        context.textAlign = 'center';
        context.fillStyle = '#ffda8a';
        context.shadowColor = '#000';
        context.shadowBlur = 16;
        context.font = '600 ' + Math.round(canvas.width / 18) + 'px Montserrat, sans-serif';
        context.fillText(mode === 'party' ? 'Happy New Year!' : 'Counting down to', canvas.width / 2, canvas.height * .2);
        context.font = '800 ' + Math.round(canvas.width / 5) + 'px Montserrat, sans-serif';
        context.fillText(year, canvas.width / 2, canvas.height * .2 + canvas.width / 5);
        // Pages opened as file:// cannot export a canvas with images.
        return new Promise(resolve => {
            try {
                canvas.toBlob(blob => resolve(blob && new File([blob], 'new-year-' + year + '.jpg', { type: 'image/jpeg' })), 'image/jpeg', .9);
            } catch {
                resolve(null);
            }
        });
    }

    // The share sheet where the browser has one, otherwise copy the link.
    const shareButton = byId('share');
    const link = document.querySelector('link[rel="canonical"]').href + '?ref=share';
    async function share() {
        if (navigator.share) {
            try {
                const data = { title: document.title, text: 'Count down to midnight with fireworks', url: link };
                const picture = navigator.canShare && await skyPicture();
                if (picture && navigator.canShare({ ...data, files: [picture] })) data.files = [picture];
                await navigator.share(data);
                track('share', { method: data.files ? 'picture' : 'sheet' });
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

    // `source` tells the tutorial how it was started.
    function special(kind, at, source) {
        specials.play(kind, at);
        playSound();
        track('fw_' + kind, { source });
        return true;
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

    // Which special a drawn path asks for, if any.
    function gestureOf(path, elapsed) {
        const from = path[0];
        const to = path[path.length - 1];
        const xs = path.map(p => p.x);
        const ys = path.map(p => p.y);
        const width = Math.max(...xs) - Math.min(...xs);
        const height = Math.max(...ys) - Math.min(...ys);
        const dx = to.x - from.x;
        const dy = to.y - from.y;
        const circle = circleOf(path);
        if (circle) return ['ripple', circle];
        // Count sideways turns of at least 40 pixels.
        let turns = 0, heading = 0, edge = from.x;
        for (const { x } of path) {
            if (heading >= 0 && x > edge || heading <= 0 && x < edge) {
                heading ||= Math.sign(x - edge);
                edge = x;
            } else if (Math.abs(x - edge) > 40) {
                ++turns;
                heading = -heading;
                edge = x;
            }
        }
        if (turns >= 3) return ['swarm', { x: (Math.max(...xs) + Math.min(...xs)) / 2, y: to.y }];
        const low = ys.indexOf(Math.max(...ys));
        if (low > 0 && Math.max(...ys) - from.y > 60 && Math.max(...ys) - to.y > 60 && Math.abs(dx) > 60
            && path[low].x > Math.min(from.x, to.x) + 20 && path[low].x < Math.max(from.x, to.x) - 20) {
            return ['constellation', { x: path[low].x, y: (from.y + path[low].y) / 2 }];
        }
        if (elapsed < 450 && Math.hypot(dx, dy) > 100) {
            if (Math.abs(dy) > Math.abs(dx)) return [dy < 0 ? 'palm' : 'meteor', { x: to.x, y: to.y }];
            return ['dandelion', { x: from.x, y: from.y, dx }];
        }
        if (elapsed >= 500 && width > 250 && height < 80) return ['waterfall', { x: to.x, y: to.y, dx }];
        return null;
    }

    let taps = 0;
    let lastTap;
    function finish(x, y, elapsed, path, timeStamp) {
        const start = path[0];
        const still = path.every(p => Math.hypot(p.x - start.x, p.y - start.y) < 15);
        const gesture = !still && gestureOf(path, elapsed);
        if (gesture && special(...gesture)) return;
        if (still && elapsed >= 3000) {
            for (let i = 0; i < 6; ++i) {
                setTimeout(() => fx.burst(innerWidth * (.15 + Math.random() * .7), innerHeight * (.14 + Math.random() * .3), 1), i * 220);
            }
            return track('heart_finale');
        }
        if (still && elapsed < 300) {
            const again = lastTap && timeStamp - lastTap.timeStamp < 400 && Math.hypot(x - lastTap.x, y - lastTap.y) < 40;
            taps = again ? taps + 1 : 1;
            lastTap = { x, y, timeStamp };
            if (taps === 2 && special('crossette', { x, y })) return;
            if (taps === 3 && special('snow')) return;
        }
        if (still && elapsed < 300 && y > innerHeight * .88) return special('geyser');
        if (still && elapsed < 300 && y < innerHeight * .1) return special('shower');
        fx.burst(x, y, Math.min(1, elapsed / 1250));
        track('firework', { source: 'tap', heart: elapsed >= 1250 });
    }

    // A shake sets off a volley. iPhones only report motion after the visitor allows it.
    let lastShake = 0;
    addEventListener('devicemotion', event => {
        const { x, y, z } = event.acceleration ?? {};
        if (Math.hypot(x ?? 0, y ?? 0, z ?? 0) < 18 || event.timeStamp - lastShake < 2000) return;
        lastShake = event.timeStamp;
        for (let i = 0; i < 5; ++i) setTimeout(() => specials.play('peony'), i * 220);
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
    // mousedown, so that preventDefault also stops the middle-button autoscroll.
    document.addEventListener('mousedown', event => {
        if (event.button !== 1 || event.target.closest('button, a')) return;
        event.preventDefault();
        special('vortex', { x: event.clientX, y: event.clientY });
    });
    document.addEventListener('pointerdown', event => {
        if (!event.isPrimary && event.pointerType === 'touch' && press?.button === 0) {
            const first = { x: press.x, y: press.y };
            stopPress();
            special('pinwheel', { x: (first.x + event.clientX) / 2, y: (first.y + event.clientY) / 2 });
            return;
        }
        if (!event.isPrimary || ![0, 2].includes(event.button) || event.target.closest('button, a')) return;
        event.preventDefault();
        stopPress();
        const { clientX: x, clientY: y, pointerId, timeStamp, button } = event;
        if (event.shiftKey && button === 0) return special('pinwheel', { x, y });
        press = { x, y, pointerId, timeStamp, button, path: [{ x, y }] };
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
    // The mouse's answer to shaking a phone: fast, all over the page, with many turns.
    let wiggle = [];
    function wiggled(event) {
        if (event.pointerType !== 'mouse' || event.buttons) return;
        const now = event.timeStamp;
        wiggle = wiggle.filter(point => now - point.t < 1200);
        const last = wiggle.at(-1);
        if (last && Math.hypot(event.clientX - last.x, event.clientY - last.y) < 40) return;
        wiggle.push({ x: event.clientX, y: event.clientY, t: now });
        let length = 0;
        let turns = 0;
        for (let i = 1; i < wiggle.length; ++i) {
            const [a, b, c] = [wiggle[i - 2], wiggle[i - 1], wiggle[i]];
            length += Math.hypot(c.x - b.x, c.y - b.y);
            if (a && (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y) < 0) ++turns;
        }
        const spread = (axis, size) =>
            Math.max(...wiggle.map(p => p[axis])) - Math.min(...wiggle.map(p => p[axis])) > size * 0.4;
        if (turns < 4 || length < (innerWidth + innerHeight) * 1.5
            || !spread('x', innerWidth) || !spread('y', innerHeight) || now - lastShake < 2000) return;
        lastShake = now;
        wiggle = [];
        for (let i = 0; i < 5; ++i) setTimeout(() => specials.play('peony'), i * 220);
        playSound();
        track('shake', { source: 'mouse' });
    }
    document.addEventListener('pointermove', event => {
        hover(event);
        wiggled(event);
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
        const { timeStamp, button, fountain, path } = press;
        stopPress();
        if (button !== 0 || fountain) return;
        const { clientX: x, clientY: y } = event;
        const elapsed = event.timeStamp - timeStamp;
        finish(x, y, elapsed, path, event.timeStamp);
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
        window.tutorial?.did('scroll');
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
            special(specials.kinds[(Number(key.slice(-1)) + 9) % 10], {}, 'key');
        } else if (key === 'ArrowUp' || key === 'ArrowDown') {
            event.preventDefault();
            special(key === 'ArrowUp' ? 'geyser' : 'shower', {}, 'key');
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
