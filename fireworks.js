(() => {
    const canvas = document.getElementById('fireworks');
    const ctx = canvas.getContext('2d');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const random = (low, high) => low + Math.random() * (high - low);
    const pick = list => list[Math.floor(Math.random() * list.length)];
    const shells = [];
    const trail = [];
    const jets = [];
    const emitters = new Map();
    let vortex;
    let charging;
    let confetti = [];
    let lettering;
    let frame = 0;
    let size;
    let previous;
    let pace;
    let lean;
    let scaleX;
    let scaleY;

    // Cache the soft light around each spark instead of blurring every frame.
    function light(color) {
        const sprite = document.createElement('canvas');
        sprite.width = sprite.height = 64;
        const brush = sprite.getContext('2d');
        const glow = brush.createRadialGradient(32, 32, 0, 32, 32, 32);
        glow.addColorStop(0, '#ffffff');
        glow.addColorStop(0.08, '#fffbe8');
        glow.addColorStop(0.17, color + 'd0');
        glow.addColorStop(0.35, color + '47');
        glow.addColorStop(1, color + '00');
        brush.fillStyle = glow;
        brush.fillRect(0, 0, 64, 64);
        // A tapered streak, dim at the tail and hot at the head. Stretching it is far cheaper than stroking paths.
        const streak = document.createElement('canvas');
        streak.width = 128;
        streak.height = 8;
        const pen = streak.getContext('2d');
        const heat = pen.createLinearGradient(0, 0, 128, 0);
        heat.addColorStop(0, color + '00');
        heat.addColorStop(0.5, color + '80');
        heat.addColorStop(0.9, color);
        heat.addColorStop(1, '#fff3d6');
        pen.fillStyle = heat;
        for (const width of [6, 3.4, 1.6]) {
            pen.globalAlpha = width > 5 ? 0.25 : 0.6;
            pen.beginPath();
            pen.moveTo(0, 4);
            pen.lineTo(128, 4 - width / 2);
            pen.lineTo(128, 4 + width / 2);
            pen.fill();
        }
        return { color, sprite, streak };
    }

    const gold = light('#ffbb52');
    const ivory = light('#ffe8bd');
    const peach = light('#ff946c');
    const ice = light('#80caff');
    const rose = light('#ff688a');
    const mint = light('#68ffce');
    const violet = light('#bd88ff');
    const palette = [gold, gold, peach, ice, rose, mint, violet];
    const colors = [gold, ice, rose, mint, violet, peach];

    function resize() {
        const scale = Math.min(devicePixelRatio, 2, Math.sqrt(3000000 / (innerWidth * innerHeight)));
        canvas.width = Math.round(innerWidth * scale);
        canvas.height = Math.round(innerHeight * scale);
        scaleX = canvas.width / innerWidth;
        scaleY = canvas.height / innerHeight;
        unrotate();
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        size = Math.max(80, Math.min(innerWidth, innerHeight, 1050) * 0.22);
        if (lettering) lettering.points = null;
    }

    function start() {
        if (!frame) {
            resize();
            previous = 0;
            pace = 16;
            lean = false;
            window.addEventListener('resize', resize);
            frame = requestAnimationFrame(draw);
        }
        return performance.now();
    }

    // Evenly spaced points on a parametric heart, flipped for canvas coordinates.
    const heartShape = (() => {
        const outline = [];
        let length = 0;
        for (let i = 0; i <= 720; ++i) {
            const a = i * Math.PI / 360;
            const x = Math.sin(a) ** 3;
            const y = (-13 * Math.cos(a) + 5 * Math.cos(2 * a) + 2 * Math.cos(3 * a) + Math.cos(4 * a) - 3) / 16;
            if (i) length += Math.hypot(x - outline[i - 1].x, y - outline[i - 1].y);
            outline.push({ x, y, length });
        }
        return Array.from({ length: 150 }, (_, i) => outline.find(point => point.length >= length * i / 150));
    })();

    // Six arms with two pairs of branches, all opening at the same pace.
    const snowflakeShape = Array.from({ length: 6 }, (_, arm) => {
        const points = [];
        const add = (along, across) => {
            const a = arm * Math.PI / 3 - Math.PI / 2;
            points.push({ x: along * Math.cos(a) - across * Math.sin(a), y: along * Math.sin(a) + across * Math.cos(a) });
        };
        for (let i = 1; i <= 13; ++i) add(i / 13, 0);
        for (const [root, reach] of [[0.42, 0.24], [0.68, 0.2]]) {
            for (let i = 1; i <= 4; ++i) {
                for (const side of [-1, 1]) add(root + reach * i / 4 * 0.6, side * reach * i / 4 * 0.8);
            }
        }
        return points;
    }).flat();
    const ringShape = Array.from({ length: 64 }, (_, i) => {
        const angle = i / 64 * Math.PI * 2;
        return { x: Math.cos(angle), y: Math.sin(angle) };
    });
    // Five points: walk the outline between alternating outer and inner corners.
    const starShape = Array.from({ length: 80 }, (_, i) => {
        const [from, to] = [Math.floor(i / 8), Math.floor(i / 8) + 1].map(corner => {
            const angle = corner / 10 * Math.PI * 2 - Math.PI / 2;
            const reach = corner % 2 ? 0.42 : 1;
            return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach };
        });
        const t = i % 8 / 8;
        return { x: from.x + (to.x - from.x) * t, y: from.y + (to.y - from.y) * t };
    });
    const spiralShape = Array.from({ length: 90 }, (_, i) => {
        const reach = 0.1 + 0.9 * (i % 30) / 29;
        const angle = Math.floor(i / 30) * Math.PI * 2 / 3 + reach * 4;
        return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach };
    });
    // A face: the rim, two eyes and a smile.
    const smileyShape = [
        ...ringShape,
        ...[-0.35, 0.35].flatMap(x => Array.from({ length: 6 }, (_, i) => (
            { x: x + Math.cos(i) * 0.07, y: -0.3 + Math.sin(i) * 0.07 }))),
        ...Array.from({ length: 24 }, (_, i) => {
            const angle = Math.PI * (0.18 + 0.64 * i / 23);
            return { x: Math.cos(angle) * 0.6, y: Math.sin(angle) * 0.6 };
        }),
    ];
    // Four leaves around the middle.
    const cloverShape = Array.from({ length: 80 }, (_, i) => {
        const angle = i / 80 * Math.PI * 2;
        const reach = Math.sqrt(Math.abs(Math.sin(2 * angle)));
        return { x: Math.cos(angle) * reach, y: Math.sin(angle) * reach };
    });
    const shapes = { clover: cloverShape, spiral: spiralShape, smiley: smileyShape, heart: heartShape, snowflake: snowflakeShape, ring: ringShape, star: starShape };

    // Relative ray count, gravity, trail length in seconds, lifetime, and the share of rays in the inner core.
    const styles = {
        peony: { count: 1, gravity: 0.13, trail: 0.75, life: 2.2, core: 0 },
        double: { count: 1.15, gravity: 0.13, trail: 0.62, life: 2.2, core: 0.36 },
        willow: { count: 0.75, gravity: 0.115, trail: 1.9, life: 3.4, core: 0 },
        heart: { count: 1, gravity: 0.07, trail: 0.2, life: 2.2, core: 0 },
        snowflake: { count: 1, gravity: 0.03, trail: 0.1, life: 2.4, core: 0 },
        ring: { count: 1, gravity: 0.08, trail: 0.3, life: 2.2, core: 0 },
        star: { count: 1, gravity: 0.05, trail: 0.15, life: 2.3, core: 0 },
        dandelion: { count: 1.5, gravity: 0.05, trail: 0.18, life: 2.4, core: 0.25 },
        clover: { count: 1, gravity: 0.05, trail: 0.15, life: 2.3, core: 0 },
        chrysanthemum: { count: 1.2, gravity: 0.1, trail: 1.2, life: 2.6, core: 0.2 },
        spiral: { count: 1, gravity: 0.05, trail: 0.2, life: 2.3, core: 0 },
        smiley: { count: 1, gravity: 0.03, trail: 0.1, life: 2.5, core: 0 },
        palm: { count: 0.2, gravity: 0.2, trail: 1.2, life: 2.8, core: 0 },
    };

    function shell(x, y, time, radius, tint, { launch = false, kind = 'peony' } = {}) {
        const style = styles[kind];
        const shape = shapes[kind];
        const count = shape ? shape.length
            : Math.round(Math.min(190, 70 + radius * 0.6) * style.count);
        const coreTint = tint === ice || tint === violet ? gold : tint === rose ? ivory : ice;
        // Rays in a group share one lifetime, so each trail segment is a single stroke.
        const groups = Array.from({ length: 8 }, (_, i) => {
            const core = i < Math.round(8 * style.core);
            return {
                core, rays: [], tint: core ? coreTint : i === 7 ? ivory : tint,
                life: style.life * random(0.72, 0.98), trail: style.trail * random(0.8, 1.2),
            };
        });
        for (let i = 0; i < count; ++i) {
            const group = groups[i % groups.length];
            let dx, dy;
            if (shape) {
                dx = radius * shape[i].x * random(0.98, 1.02);
                dy = radius * shape[i].y * random(0.98, 1.02);
            } else {
                const angle = (i + Math.random()) * Math.PI * 2 / count;
                const speed = radius * (group.core ? 0.46 : 1) * random(0.82, 1.1) * Math.sqrt(1 - Math.random() ** 2);
                dx = Math.cos(angle) * speed;
                dy = Math.sin(angle) * speed;
            }
            group.rays.push({ dx, dy, phase: random(0, 6.28), shed: random(0.1, style.life - 1) });
        }
        if (shells.length >= 24) shells.shift();
        shells.push({ x, y, time, radius, tint, groups, launch, gravity: radius * style.gravity, life: style.life });
    }

    function glow(tint, x, y, diameter, alpha, target = ctx) {
        target.globalAlpha = alpha;
        target.drawImage(tint.sprite, x - diameter / 2, y - diameter / 2, diameter, diameter);
    }

    // Draws part of a streak between two points. Call unrotate() after the last one.
    function streak(tint, fromX, fromY, toX, toY, width, start, end) {
        const dx = toX - fromX;
        const dy = toY - fromY;
        const across = width / (Math.hypot(dx, dy) || 1);
        ctx.setTransform(scaleX * dx, scaleY * dy, -scaleX * dy * across, scaleY * dx * across, scaleX * fromX, scaleY * fromY);
        ctx.drawImage(tint.streak, start * 128, 0, (end - start) * 128, 8, 0, -0.5, 1, 1);
    }
    function unrotate() {
        ctx.setTransform(scaleX, 0, 0, scaleY, 0, 0);
    }

    function charge(x, y) {
        charging = { x, y, time: start() };
    }

    function trace(x, y) {
        if (!charging) return;
        const { x: fromX, y: fromY } = charging;
        if (Math.hypot(x - fromX, y - fromY) < 4) return;
        if (trail.length >= 240) trail.shift();
        trail.push({ fromX, fromY, x, y, time: performance.now(), phase: random(0, 6.28) });
        charging.x = x;
        charging.y = y;
    }

    function release() {
        charging = null;
    }

    function fountain(id, origin) {
        const time = start();
        const source = { ...origin(), origin, time: time - 50 };
        emitSparks(source, time);
        if (!reduced.matches) emitters.set(id, source);
    }

    function stopFountain(id) {
        emitters.delete(id);
    }

    function emitSparks(source, time) {
        // Fill the path between frames even when the cursor moves fast.
        const { x, y } = source.origin();
        const distance = Math.hypot(x - source.x, y - source.y);
        const dt = Math.max(0, time - source.time);
        const count = Math.min(36, Math.ceil(dt * .15 + distance / 6));
        for (let i = 0; i < count; ++i) {
            const t = (i + 1) / count;
            jets.push({
                x: source.x + (x - source.x) * t, y: source.y + (y - source.y) * t,
                time: time - Math.min(dt, 40) * (1 - t),
                life: random(650, 1050), tint: colors[Math.floor(Math.random() * colors.length)],
                drift: size * random(-0.72, 0.72), height: size * random(0.65, 1.8),
            });
        }
        source.x = x;
        source.y = y;
        source.time = time;
        glow(gold, x, y, 36, 1);
        if (jets.length > 780) jets.splice(0, jets.length - 780);
    }

    function swirl(x, y, direction) {
        const now = start();
        // Each wheel event nudges the same spiral. The animation clock never restarts.
        vortex ??= { x, y, angle: 0, speed: 0, radius: 0, alpha: 0, previous: now };
        vortex.toX = x;
        vortex.toY = y;
        vortex.direction = direction;
        vortex.lastInput = now;
    }

    function drawJets(now, still) {
        for (let i = jets.length - 1; i >= 0; --i) {
            const { x, y, time, life, drift, height, tint } = jets[i];
            const age = Math.max(0, (now - time) / life);
            if (age >= 1) {
                jets.splice(i, 1);
                continue;
            }
            const t = still ? 0.28 : age;
            const tail = Math.max(0, t - 0.065);
            const px = x + drift * t;
            const py = y + height * 4 * t * (t - 0.91);
            const fade = Math.min(1, (1 - age) * 3) * (still ? 0.35 : 1);
            ctx.globalAlpha = fade * 0.8;
            streak(tint, x + drift * tail, y + height * 4 * tail * (tail - 0.91), px, py, 4, 0, 1);
            unrotate();
            glow(tint, px, py, 16, fade);
        }
    }

    function drawVortex(now, still) {
        const v = vortex;
        const idle = now - v.lastInput;
        if (idle > 1400) {
            vortex = null;
            return;
        }
        const dt = Math.min(0.05, Math.max(0, now - v.previous) / 1000);
        v.previous = now;
        const follow = 1 - Math.exp(-dt * 10);
        v.x += (v.toX - v.x) * follow;
        v.y += (v.toY - v.y) * follow;
        v.speed += ((idle < 300 ? v.direction * 4.2 : 0) - v.speed) * (1 - Math.exp(-dt * 4));
        v.angle += still ? 0 : v.speed * dt;
        v.radius += (size * 1.28 - v.radius) * (1 - Math.exp(-dt * 4));
        v.alpha += ((idle < 400 ? 1 : 0) - v.alpha) * (1 - Math.exp(-dt * (idle < 400 ? 10 : 5)));
        const radius = still ? size : v.radius;
        for (let arm = 0; arm < 3; ++arm) {
            const tint = colors[arm];
            ctx.beginPath();
            ctx.moveTo(v.x, v.y);
            for (let i = 1; i <= 48; ++i) {
                const r = radius * i / 48;
                const angle = arm * Math.PI * 2 / 3 + v.angle - i * 0.105;
                const px = v.x + r * Math.cos(angle);
                const py = v.y + r * Math.sin(angle);
                ctx.lineTo(px, py);
                glow(tint, px, py, 15, v.alpha);
                glow(ivory, px + Math.sin(i) * 12, py + Math.cos(i) * 12, 7, v.alpha * 0.7);
            }
            ctx.strokeStyle = tint.color;
            ctx.globalAlpha = v.alpha * 0.55;
            ctx.lineWidth = 1.4;
            ctx.stroke();
        }
    }

    function drawSparkler(now, still) {
        while (trail.length && now - trail[0].time >= 1900) trail.shift();
        ctx.strokeStyle = gold.color;
        for (const { fromX, fromY, x, y, time, phase } of trail) {
            const age = Math.max(0, now - time) / 1000;
            const fade = Math.min(1, 1.9 - age);
            ctx.beginPath();
            ctx.moveTo(fromX, fromY);
            ctx.lineTo(x, y);
            ctx.lineWidth = 7;
            ctx.globalAlpha = fade * 0.14;
            ctx.stroke();
            ctx.lineWidth = 1.8;
            ctx.globalAlpha = fade;
            ctx.stroke();
            glow(gold, x, y, 13, fade);
            if (!still) {
                const drift = 3 + age * 12;
                glow(ivory, x + drift * Math.cos(phase), y + drift * Math.sin(phase) + 7 * age ** 2,
                    10, fade * (0.6 + 0.4 * Math.sin(phase + age * 13)));
            }
        }
        if (!charging) return;
        const { x, y, time } = charging;
        const power = Math.max(0, Math.min(1, (now - time) / 1250));
        const tint = power === 1 ? rose : gold;
        const radius = still ? 22 : 14 + power * 22;
        glow(tint, x, y, 48, 0.9);
        ctx.strokeStyle = tint.color;
        ctx.globalAlpha = 0.95;
        ctx.beginPath();
        ctx.lineWidth = 2;
        ctx.arc(x, y, radius, -Math.PI / 2, Math.PI * (still ? 1.5 : 2 * power - 0.5));
        ctx.stroke();
        if (still) return;
        for (let i = 0; i < 24; ++i) {
            const a = now / 550 + i * Math.PI / 12;
            const r = radius + (1 - power) * (14 + 12 * Math.sin(3 * a));
            glow(tint, x + r * Math.cos(a), y + r * Math.sin(a), 12, 0.65 + 0.35 * Math.cos(5 * a));
        }
    }

    // Sample the same glyphs and line box as the live title, once per layout.
    function sampleYear({ year, element, layer }) {
        const width = element.clientWidth;
        const height = element.clientHeight;
        layer.canvas.width = width * 2;
        layer.canvas.height = height * 3;
        layer.globalCompositeOperation = 'lighter';
        const mask = document.createElement('canvas');
        mask.width = Math.ceil(width);
        mask.height = Math.ceil(height);
        const brush = mask.getContext('2d');
        const style = getComputedStyle(element);
        brush.font = `${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
        brush.letterSpacing = style.letterSpacing;
        brush.textAlign = 'center';
        const metrics = brush.measureText(year);
        const baseline = (height + metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent) / 2;
        brush.fillText(year, width / 2, baseline);
        const pixels = brush.getImageData(0, 0, mask.width, mask.height).data;
        const step = Math.max(2.6, width / 125);
        const points = [];
        for (let row = 0; row < height; row += step) {
            for (let col = 0; col < width; col += step) {
                const x = col + Math.random() * step;
                const y = row + Math.random() * step;
                if (pixels[4 * (Math.floor(y) * mask.width + Math.floor(x)) + 3] > 128) {
                    const angle = Math.random() * 2 * Math.PI;
                    const reach = width * random(0.1, 0.6);
                    points.push({
                        x: x - width / 2, y: y - height / 2,
                        vx: reach * Math.cos(angle), vy: reach * Math.sin(angle) * 0.39,
                        phase: angle, duration: random(0.89, 1.4),
                        size: step * random(1.9, 3.8), tint: Math.random() < 0.3 ? ivory : gold,
                    });
                }
            }
        }
        return points;
    }

    function drawYear(t) {
        // A page opened on New Year's Day may still be swapping in the local fonts.
        if (!lettering.points && document.fonts.status === 'loading' && t < 0.5) return;
        lettering.points ??= sampleYear(lettering);
        const { layer } = lettering;
        layer.clearRect(0, 0, layer.canvas.width, layer.canvas.height);
        const cx = layer.canvas.width / 2;
        const cy = layer.canvas.height / 2;
        const fade = Math.min(1, t * 4, (2.6 - t) / 0.8);
        for (const point of lettering.points) {
            // The initial burst disperses, then each spark eases into its glyph.
            const p = Math.min(1, t / point.duration);
            const gather = 1 - (1 - p) ** 3;
            const scatter = 6.75 * p * (1 - p) ** 2;
            const x = cx + point.x * gather + point.vx * scatter;
            const y = cy + point.y * gather + point.vy * scatter;
            const twinkle = 0.77 + 0.23 * Math.sin(point.phase + t * 12);
            glow(point.tint, x, y, point.size * (0.65 + 0.35 * p), fade * twinkle, layer);
        }
    }

    function rocket({ x, y, tint }, age) {
        // The rocket slows as it approaches its apex.
        for (let i = 0; i < 18; i++) {
            const t = -(age - i * 0.012) / 0.55;
            if (t > 1) break;
            const px = x + (innerWidth / 2 - x) * 0.24 * t;
            const py = y + (innerHeight * 0.83 - y) * t * (0.4 + 0.6 * t);
            glow(tint, px, py, i === 0 ? 19 : 6, (1 - i / 18) * (1 - t));
        }
    }

    const SEGMENTS = 8;
    function bloom({ x, y, radius, tint, groups, gravity, life }, t, opacity) {
        glow(tint, x, y, radius * (1.1 + t * 1.8), opacity * Math.exp(-4.5 * t));
        const reach = [];
        const drop = [];
        for (const group of groups) {
            const { rays } = group;
            if (t < group.life) {
                const fade = opacity * Math.min(1, (group.life - t) * 1.5);
                for (let k = 0; k <= SEGMENTS; ++k) {
                    const age = Math.max(0, t - group.trail * (1 - k / SEGMENTS));
                    reach[k] = 1 - Math.exp(-2.65 * age);
                    drop[k] = gravity * age * age;
                }
                // Short trails are nearly straight. Long ones need more pieces to bend with gravity.
                ctx.globalAlpha = fade;
                const step = group.trail <= 1 ? 4 : lean ? 2 : 1;
                for (let k = step; k <= SEGMENTS; k += step) {
                    const j = k - step;
                    for (const { dx, dy } of rays) {
                        streak(group.tint, x + dx * reach[j], y + dy * reach[j] + drop[j],
                            x + dx * reach[k], y + dy * reach[k] + drop[k], 5, j / SEGMENTS, k / SEGMENTS);
                    }
                }
                unrotate();
                ctx.fillStyle = '#fff1cf';
                for (const { dx, dy, phase } of rays) {
                    const shimmer = 0.7 + 0.3 * Math.sin(phase + t * 32);
                    glow(group.tint, x + dx * reach[SEGMENTS], y + dy * reach[SEGMENTS] + drop[SEGMENTS],
                        7 + 9 * shimmer, fade * shimmer);
                    if (lean) continue;
                    // Glitter crackles along the trail behind each spark.
                    for (let k = 1; k < SEGMENTS; k += 2) {
                        const spark = Math.sin(phase * (k + 3) + t * 23);
                        if (spark < 0.2) continue;
                        ctx.globalAlpha = fade * spark * k / SEGMENTS;
                        ctx.fillRect(x + dx * reach[k] + 2.5 * Math.cos(phase * k),
                            y + dy * reach[k] + drop[k] + 2.5 * Math.sin(phase * k), 1.5, 1.5);
                    }
                }
            }

            if (lean) continue;
            // A drifting ember breaks away from each trail and lingers after it fades.
            for (const { dx, dy, phase, shed } of rays) {
                const drift = t - shed;
                if (drift <= 0 || drift >= 1) continue;
                const distance = 1 - Math.exp(-2.65 * shed) + drift * 0.09;
                const shimmer = 0.6 + 0.4 * Math.sin(phase + t * 27);
                glow(ivory, x + dx * distance + Math.sin(phase) * drift * 7,
                    y + dy * distance + gravity * (shed * shed + drift * (1 + shed)), 8,
                    opacity * shimmer * (1 - drift));
            }
        }
    }

    // Light that the bursts cast on the scenery.
    function lights() {
        const now = performance.now();
        const list = [];
        for (const { x, y, time, tint, radius } of shells) {
            const age = (now - time) / 1000;
            const power = Math.min(1, age * 14) * Math.exp(-1.9 * age) * Math.min(1.2, radius / size);
            if (age > 0 && power > 0.02) list.push({ x, y, tint, power });
        }
        return list;
    }

    function draw(now) {
        const still = reduced.matches;
        // A device that falls behind drops the fine glitter until the sky is quiet again.
        if (previous) pace += (Math.min(100, now - previous) - pace) * 0.1;
        previous = now;
        lean ||= pace > 26;
        ctx.clearRect(0, 0, innerWidth, innerHeight);
        for (let i = shells.length - 1; i >= 0; i--) {
            const item = shells[i];
            const age = (now - item.time) / 1000;
            if (age >= (still ? 0.75 : item.life)) {
                shells.splice(i, 1);
            } else if (age < 0) {
                if (item.launch && !still) rocket(item, age);
            } else if (still) {
                bloom(item, 0.56, 1 - age / 0.75);
            } else {
                bloom(item, age, 1);
            }
        }
        if (still) confetti.length = 0;
        for (let i = confetti.length - 1; i >= 0; i--) {
            const piece = confetti[i];
            const t = (now - piece.time) / piece.duration;
            if (t >= 1) {
                confetti.splice(i, 1);
            } else if (t > 0) {
                const angle = piece.phase + t * 15;
                ctx.save();
                ctx.translate(piece.x + 24 * Math.sin(angle), (innerHeight + 20) * t - 10);
                ctx.rotate(angle * 0.6);
                ctx.globalAlpha = Math.min(0.85, (1 - t) * 4);
                ctx.fillStyle = Math.cos(angle) > 0 ? '#ffeab4' : '#e89a38';
                ctx.fillRect(-2, -4, 4 * Math.cos(angle), 8);
                ctx.restore();
            }
        }

        if (lettering) {
            const elapsed = (now - lettering.time) / 1000;
            if (still || elapsed >= 2.6) clearYear();
            else if (elapsed > 0) drawYear(elapsed);
        }
        if (charging || trail.length) drawSparkler(now, still);
        for (const source of emitters.values()) emitSparks(source, now);
        if (still) emitters.clear();
        if (jets.length) drawJets(now, still);
        if (vortex) drawVortex(now, still);
        if (shells.length || confetti.length || lettering || charging || trail.length || jets.length || emitters.size || vortex) {
            frame = requestAnimationFrame(draw);
        } else {
            window.removeEventListener('resize', resize);
            frame = 0;
        }
    }

    // A taste before midnight: one more kind at each step of the last day.
    // The rest are saved for the new year.
    function unlocked() {
        const left = window.fireworks.remaining ?? Infinity;
        const stages = [86400000, 43200000, 21600000, 10800000, 3600000, 600000].filter(ahead => left <= ahead).length;
        return kinds.slice(0, 1 + stages);
    }

    function burst(x, y, power = 0) {
        const now = start();
        const heart = power >= 1;
        const radius = size * (heart ? 1.42 : random(0.9, 1.2) + power * 0.36);
        // The grand effects first appear at midnight.
        const party = document.body.dataset.stage === 'party';
        const kind = heart ? 'heart' : pick(party ? [...kinds, 'double'] : unlocked());
        shell(x, y, now, radius, heart ? rose : kind === 'willow' ? gold : kind === 'snowflake' ? ice : pick(palette), { kind });
    }

    // In unlock order: the first ones open before midnight.
    const kinds = ['peony', 'double', 'dandelion', 'clover', 'chrysanthemum', 'willow', 'snowflake', 'ring', 'star', 'palm', 'spiral', 'smiley'];
    const available = () => document.body.dataset.stage === 'party' ? kinds : unlocked();

    // One chosen shell. A delay shows its rocket climbing first.
    function fire(x, y, { kind = 'peony', radius, scale = 1, delay = 0 } = {}) {
        const tint = kind === 'heart' ? rose : kind === 'willow' ? gold : kind === 'snowflake' ? ice : pick(palette);
        const now = start();
        shell(x, y, now + delay, radius ?? size * scale, tint, { launch: delay > 0, kind });
    }

    function writeYear(year, element) {
        if (reduced.matches) return;
        clearYear();
        // Keep the sparks in the same 3D plane as the moving numbers.
        const overlay = document.createElement('canvas');
        overlay.setAttribute('aria-hidden', 'true');
        element.after(overlay);
        lettering = { year, element, time: start(), layer: overlay.getContext('2d') };
    }

    function clearYear() {
        lettering?.layer.canvas.remove();
        lettering = null;
    }

    function clear() {
        cancelAnimationFrame(frame);
        window.removeEventListener('resize', resize);
        frame = 0;
        clearYear();
        release();
        emitters.clear();
        vortex = null;
        shells.length = confetti.length = trail.length = jets.length = 0;
        ctx.clearRect(0, 0, innerWidth, innerHeight);
    }

    function show() {
        const now = start();
        shells.length = 0;
        const portrait = innerHeight > innerWidth;
        const sideY = portrait ? 0.6 : 0.43;
        const sequence = [
            [0, 0.18, portrait ? 0.19 : 0.31, 1.1, gold, 'double'],
            [550, 0.82, portrait ? 0.21 : 0.25, 1.2, peach, 'double'],
            [950, 0.84, sideY, 0.7, ice, 'peony'], [1350, 0.16, sideY, 0.8, mint, 'peony'],
            [1850, 0.5, 0.12, 0.85, violet, 'double'], [2450, 0.14, 0.24, 1.25, gold, 'willow'],
            [2600, 0.86, portrait ? 0.23 : 0.33, 1.2, rose, 'double'],
            [3500, 0.27, 0.19, 1, ice, 'snowflake'], [3800, 0.74, 0.17, 1, ice, 'snowflake'],
            [4600, 0.1, 0.36, 0.9, violet, 'peony'], [4800, 0.9, 0.3, 0.95, mint, 'double'],
            [5700, 0.2, 0.22, 1.35, gold, 'willow'], [5850, 0.8, 0.22, 1.35, gold, 'willow'],
            [6000, 0.5, 0.1, 1.1, gold, 'willow'],
        ];
        for (const [delay, x, y, scale, tint, kind] of sequence) {
            if (reduced.matches && delay > 550) break;
            shell(x * innerWidth, y * innerHeight, now + (reduced.matches ? 0 : delay),
                size * scale, tint, { launch: delay > 0, kind });
        }
        if (reduced.matches) return;
        confetti = Array.from({ length: Math.min(130, innerWidth / 8) }, () => ({
            time: now + random(0, 4200), x: Math.random() * innerWidth,
            duration: random(2600, 3900), phase: random(0, 6.28),
        }));
    }

    window.fireworks = { burst, fire, kinds, available, show, writeYear, charge, trace, release, fountain, stopFountain, swirl, clear, lights };
})();
