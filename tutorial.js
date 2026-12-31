// A hands-on tour of every action, for a finger or for a mouse and keyboard.
// It moves on when the visitor does the action (countdown.js reports them through did()).
(() => {
    const touch = matchMedia('(pointer: coarse)').matches;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const Tap = touch ? 'Tap' : 'Click';
    const tap = touch ? 'tap' : 'click';

    // Demos use shares of the screen. `path` is drawn over `time` ms. `taps` and `hold` stay in one place.
    const circle = Array.from({ length: 33 }, (_, i) => {
        const a = i / 32 * Math.PI * 2 - Math.PI / 2;
        return [Math.cos(a), Math.sin(a)];
    });
    const middle = [.5, .3];
    const is = name => event => event === name;
    const byKey = test => (event, params) => params?.source === 'key' && test.test(event);
    const steps = [
        { text: `${Tap} the sky: a firework`, done: is('firework'), taps: 1 },
        { text: 'Hold, and let go when the ring turns pink: a heart', done: (event, params) => event === 'firework' && params?.heart, hold: 1500 },
        { text: 'Drag: draw with light', done: is('draw'), path: [[.35, .35], [.45, .22], [.55, .36], [.65, .24]], time: 1600 },
        { text: `Double ${tap}: a splitting cross`, done: is('fw_crossette'), taps: 2 },
        { text: `Triple ${tap}: snowfall`, done: is('fw_snow'), taps: 3 },
        { text: 'Flick sideways: dandelion seeds', done: is('fw_dandelion'), path: [[.32, .3], [.68, .3]], time: 280 },
        { text: 'Flick up: a palm tree', done: is('fw_palm'), path: [[.5, .55], [.5, .2]], time: 280 },
        { text: 'Flick down: a meteor', done: is('fw_meteor'), path: [[.5, .2], [.5, .55]], time: 280 },
        { text: 'Drag slowly sideways: a golden waterfall', done: is('fw_waterfall'), path: [[.12, .25], [.88, .25]], time: 1900 },
        { text: 'Draw a zigzag: a swarm of fireflies', done: is('fw_swarm'), path: [[.3, .2], [.7, .26], [.3, .32], [.7, .38], [.3, .44]], time: 1500 },
        { text: 'Draw a circle: shockwaves', done: is('fw_ripple'), path: circle, round: true, time: 1500 },
        { text: 'Draw a V: a constellation', done: is('fw_constellation'), path: [[.36, .2], [.5, .45], [.64, .2]], time: 1100 },
        { text: 'Hold a fountain by the lake: it lights up', done: (event, params) => event === 'fountain' && params?.source === 'tap', hold: 1800, at: 'fountain' },
        { text: `${Tap} the lake: soaring fountains`, done: is('fw_geyser'), taps: 1, at: [.5, .91] },
        { text: `${Tap} the top of the sky: falling stars`, done: is('fw_shower'), taps: 1, at: [.5, .085] },
        ...touch ? [
            { text: `${Tap} with two fingers: a spinning wheel`, done: is('fw_pinwheel'), taps: 1, two: true },
            ...window.DeviceMotionEvent ? [{ text: 'Shake your phone: a volley', icon: 'phone', done: is('shake') }] : [],
        ] : [
            { text: '+ click: a spinning wheel', keys: ['Shift'], done: is('fw_pinwheel'), taps: 1 },
            { text: 'Hold the right button and move: sparks', icon: 'right', done: (event, params) => event === 'fountain' && params?.source === 'right_click', path: [[.35, .3], [.65, .3]], time: 1200 },
            { text: 'Scroll: the stars spin', icon: 'wheel', done: is('scroll') },
            { text: 'Click the scroll wheel: a vortex', icon: 'wheel', done: is('fw_vortex'), taps: 1 },
            { text: 'Move the mouse wildly all over: a volley', done: is('shake'), path: [[.1, .8], [.85, .15], [.2, .2], [.8, .8], [.1, .4], [.9, .3], [.3, .8]], time: 1100 },
            { text: ': each number is a different firework', keys: ['1', '…', '9', '0'], done: byKey(/^fw_(?!geyser|shower)/) },
            { text: ': soaring fountains and falling stars', keys: ['↑', '↓'], done: byKey(/^fw_(geyser|shower)/) },
            { text: ': hold to light the fountains', keys: ['←', '→'], done: byKey(/^fountain$/) },
            { text: ': a firework in a random place', keys: ['Space'], done: byKey(/^firework$/) },
            { text: ': sound and fullscreen', keys: ['M', 'F'], done: event => /^(sound_|fullscreen)/.test(event) },
        ],
        { text: 'Last one, hold for three seconds: a finale of hearts', done: is('heart_finale'), hold: 3100 },
    ];

    const make = (tag, props, ...children) => {
        const element = Object.assign(document.createElement(tag), props);
        element.append(...children);
        return element;
    };
    const opener = make('button', { id: 'help', type: 'button', textContent: '?', title: 'Tutorial' });
    opener.setAttribute('aria-label', 'Tutorial');
    const count = make('span', { className: 'count' });
    const title = make('b');
    const reward = make('span');
    const icon = make('div', { className: 'icon' });
    icon.setAttribute('aria-hidden', 'true');
    const icons = {
        phone: '<svg class="shake" viewBox="0 0 32 32"><rect x="10" y="4" width="12" height="24" rx="3"/><path d="M14.5 24.5h3M4 11v10M28 11v10"/></svg>',
        right: '<svg viewBox="0 0 32 32"><path class="hot" d="M16 4a8 8 0 0 1 8 8v2h-8z"/><rect x="8" y="4" width="16" height="24" rx="8"/><path d="M8 14h16M16 4v10"/></svg>',
        wheel: '<svg viewBox="0 0 32 32"><rect x="8" y="4" width="16" height="24" rx="8"/><rect class="hot" x="14" y="8" width="4" height="8" rx="2"/></svg>',
        done: '<svg viewBox="0 0 32 32"><path class="tick" pathLength="1" d="m7 17 6.5 6.5L26 10"/></svg>',
    };
    const task = make('p');
    task.setAttribute('role', 'status');
    const bar = make('div', { className: 'progress' }, ...steps.map(() => make('i')));
    const back = make('button', { type: 'button', textContent: 'Back' });
    const skip = make('button', { type: 'button', className: 'skip', textContent: 'Skip' });
    const close = make('button', { type: 'button', className: 'close', textContent: '×', title: 'Close the tutorial' });
    close.setAttribute('aria-label', 'Close the tutorial');
    const card = make('div', { id: 'tutorial', hidden: true },
        close, make('div', { className: 'lesson' }, icon, task), bar, make('div', { className: 'row' }, count, back, skip));
    const demo = make('div', { id: 'demo', className: touch ? 'finger' : 'mouse', hidden: true });
    demo.setAttribute('aria-hidden', 'true');
    demo.innerHTML = `<svg><path/></svg><div class="pointer">${touch ? ''
        : '<svg viewBox="0 0 24 24"><path d="M5 2v17l4.6-4.3 2.8 6.6 2.9-1.2-2.8-6.5H19z"/></svg>'}</div>`;
    const line = demo.querySelector('path');
    const pointer = demo.querySelector('.pointer');
    document.body.append(demo, card, opener);

    let index = -1;
    let waiting;
    let moves = [];
    const report = (name, params) => window.gtag?.('event', name, params);

    function spot({ at }) {
        if (at === 'fountain') {
            const { x, y } = window.specials.nozzles()[0];
            return [x, y + 14];
        }
        const [x, y] = at ?? middle;
        return [x * innerWidth, y * innerHeight];
    }

    function showDemo() {
        moves.forEach(move => move.cancel());
        moves = [];
        const step = steps[index];
        const shown = step && !waiting && (step.path || step.taps || step.hold);
        demo.hidden = !shown;
        if (!shown) return;
        demo.classList.toggle('two', Boolean(step.two));
        const reach = Math.min(innerWidth, innerHeight) * .16;
        const points = !step.path ? [spot(step)]
            : step.path.map(([x, y]) => step.round
                ? [innerWidth / 2 + x * reach, innerHeight * .32 + y * reach] : [x * innerWidth, y * innerHeight]);
        line.setAttribute('d', step.path ? 'M' + points.map(point => point.join(' ')).join('L') : '');
        const place = ([x, y], scale) => `translate(${x}px, ${y}px) scale(${scale})`;
        const last = points[points.length - 1];
        if (reduced.matches) {
            pointer.style.transform = place(last, 1);
            return;
        }
        // Arrive, press, act, let go, rest.
        const frames = [{ t: 0, at: points[0], s: 1.5, o: 0 }, { t: 350, at: points[0], s: 1.25, o: 1 }];
        let t = 450;
        if (step.path) {
            const lengths = points.map((p, i) => (i ? Math.hypot(p[0] - points[i - 1][0], p[1] - points[i - 1][1]) : 0));
            const total = lengths.reduce((a, b) => a + b);
            let sum = 0;
            points.forEach((point, i) => {
                sum += lengths[i];
                frames.push({ t: t + step.time * sum / total, at: point, s: 1, o: 1 });
            });
            t += step.time;
        } else if (step.hold) {
            frames.push({ t, at: last, s: .85, o: 1 }, { t: t + step.hold, at: last, s: .85, o: 1 });
            t += step.hold;
        } else {
            for (let i = 0; i < step.taps; ++i) {
                frames.push({ t, at: last, s: .8, o: 1 }, { t: t + 110, at: last, s: 1.25, o: 1 });
                t += 220;
            }
        }
        frames.push({ t: t + 250, at: last, s: 1.5, o: 0 });
        const duration = t + 1300;
        frames.push({ t: duration, at: last, s: 1.5, o: 0 });
        moves.push(pointer.animate(frames.map(({ t: time, at, s, o }) =>
            ({ offset: time / duration, transform: place(at, s), opacity: o })), { duration, iterations: Infinity }));
        if (step.path) {
            const length = line.getTotalLength();
            line.style.strokeDasharray = length;
            moves.push(line.animate([
                { strokeDashoffset: length, opacity: 1, offset: 0 }, { strokeDashoffset: length, opacity: 1, offset: 450 / duration },
                { strokeDashoffset: 0, opacity: 1, offset: t / duration }, { strokeDashoffset: 0, opacity: 0, offset: (t + 500) / duration },
                { strokeDashoffset: 0, opacity: 0, offset: 1 },
            ], { duration, iterations: Infinity }));
        }
    }

    function mark(passed) {
        [...bar.children].forEach((part, i) => { part.className = i < passed ? 'past' : i === passed ? 'now' : ''; });
    }

    function show(to) {
        clearTimeout(waiting);
        waiting = null;
        index = to;
        const step = steps[index];
        card.classList.remove('done');
        const [what, gift] = (step?.text ?? 'You know them all: enjoy the show!').split(': ');
        title.replaceChildren(...(step?.keys ?? []).map(key => make('kbd', { textContent: key })), what);
        reward.textContent = gift[0].toUpperCase() + gift.slice(1);
        task.replaceChildren(title, ' ', reward);
        icon.innerHTML = step ? icons[step.icon] ?? '' : icons.done;
        icon.hidden = !icon.innerHTML;
        if (!reduced.matches) task.animate([{ opacity: 0, transform: 'translateY(8px)' }, { opacity: 1, transform: 'none' }], { duration: 350, easing: 'ease-out' });
        count.textContent = step ? `${index + 1} / ${steps.length}` : '';
        mark(index);
        back.hidden = !index || !step;
        skip.hidden = !step;
        if (!step) {
            report('tutorial_done');
            waiting = setTimeout(stop, 5000);
        }
        showDemo();
    }

    function did(name, params) {
        if (index < 0 || waiting || !steps[index]?.done(name, params)) return;
        // Leave time to enjoy the result.
        card.classList.add('done');
        mark(index + 1);
        icon.innerHTML = icons.done;
        icon.hidden = false;
        waiting = setTimeout(() => show(index + 1), 1900);
        showDemo();
    }

    function start(params) {
        document.body.classList.add('touring');
        opener.classList.remove('new');
        try { localStorage.setItem('newYearTutorial', '1'); } catch {}
        card.hidden = false;
        report('tutorial_start', params);
        show(0);
    }

    function stop() {
        if (index < 0) return;
        if (index < steps.length) report('tutorial_closed', { step: index + 1 });
        clearTimeout(waiting);
        waiting = null;
        index = -1;
        card.hidden = true;
        document.body.classList.remove('touring');
        showDemo();
    }

    for (const [button, run] of [[opener, () => start()], [close, stop], [back, () => show(index - 1)], [skip, () => show(index + 1)]]) {
        button.addEventListener('click', event => {
            run();
            if (event.detail) button.blur(); // So that Space launches fireworks, not the button.
        });
    }
    // The demo steps aside while the visitor tries.
    addEventListener('pointerdown', () => demo.classList.add('away'));
    for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => demo.classList.remove('away'));
    addEventListener('keydown', event => { if (event.key === 'Escape') stop(); });
    addEventListener('resize', () => { if (index >= 0) showDemo(); });
    // It opens by itself on the first visit, but never over the last seconds or the midnight show.
    let seen = true;
    try { seen = Boolean(localStorage.getItem('newYearTutorial')); } catch {}
    if (!seen) {
        opener.classList.add('new');
        setTimeout(() => {
            if (index < 0 && !document.hidden && document.body.dataset.stage !== 'final' && !window.midnightShow.running) start({ auto: true });
        }, 1500);
    }

    window.tutorial = { did, stop };
})();
