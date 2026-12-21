(() => {
    const canvas = document.getElementById('fireworks');
    const ctx = canvas.getContext('2d');
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const random = (low, high) => low + Math.random() * (high - low);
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
        return { color, sprite };
    }

    const gold = light('#ffbb52');
    const ivory = light('#ffe8bd');
    const peach = light('#ff946c');
    const ice = light('#80caff');
    const rose = light('#ff688a');
    const palette = [gold, ivory, gold, peach, ice];
    const colors = [gold, ice, rose, light('#68ffce'), light('#bd88ff'), peach];

    function resize() {
        const scale = Math.min(devicePixelRatio, 2, Math.sqrt(3000000 / (innerWidth * innerHeight)));
        canvas.width = Math.round(innerWidth * scale);
        canvas.height = Math.round(innerHeight * scale);
        ctx.scale(canvas.width / innerWidth, canvas.height / innerHeight);
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        size = Math.max(80, Math.min(innerWidth, innerHeight, 1050) * 0.22);
        if (lettering) lettering.points = null;
    }

    function start() {
        if (!frame) {
            resize();
            window.addEventListener('resize', resize);
            frame = requestAnimationFrame(draw);
        }
        return performance.now();
    }

    function shell(x, y, time, radius, tint, { launch = false, heart = false } = {}) {
        const rays = [];
        const count = heart ? 168 : Math.round(Math.min(138, 48 + radius * 0.43));
        for (let i = 0; i < count; ++i) {
            const angle = (i + Math.random()) * Math.PI * 2 / count;
            let dx, dy;
            if (heart) {
                // A parametric heart with its vertical axis flipped for canvas coordinates.
                dx = radius * Math.sin(angle) ** 3;
                dy = radius * (-13 * Math.cos(angle) + 5 * Math.cos(2 * angle)
                    + 2 * Math.cos(3 * angle) + Math.cos(4 * angle) - 3) / 16;
            } else {
                const speed = radius * random(0.75, 1.1) * Math.sqrt(1 - Math.random() ** 2);
                dx = Math.cos(angle) * speed;
                dy = Math.sin(angle) * speed;
            }
            rays.push({
                dx, dy, life: random(heart ? 1.65 : 1.1, 1.98),
                phase: random(0, 6.28), shed: random(0.1, 1.15),
                length: random(0.2, 0.52), tint: Math.random() < 0.24 ? ivory : tint,
            });
        }
        if (shells.length >= 10) shells.shift();
        shells.push({ x, y, time, radius, tint, rays, launch });
    }

    function glow(tint, x, y, diameter, alpha, target = ctx) {
        target.globalAlpha = alpha;
        target.drawImage(tint.sprite, x - diameter / 2, y - diameter / 2, diameter, diameter);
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
            ctx.strokeStyle = tint.color;
            ctx.lineWidth = 1.3;
            ctx.globalAlpha = fade * 0.65;
            ctx.beginPath();
            ctx.moveTo(x + drift * tail, y + height * 4 * tail * (tail - 0.91));
            ctx.lineTo(px, py);
            ctx.stroke();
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

    function bloom({ x, y, radius, tint, rays }, t, opacity) {
        const gravity = radius * 0.11;
        const travel = 1 - Math.exp(-2.65 * t);
        glow(tint, x, y, radius * (0.4 + travel * 1.6), opacity * Math.exp(-3.5 * t));
        ctx.fillStyle = '#ffedc1';

        for (const ray of rays) {
            const { dx, dy, life, phase, shed } = ray;
            const shimmer = 0.7 + 0.3 * Math.sin(phase + t * 32);
            if (t < life) {
                const px = x + dx * travel;
                const py = y + dy * travel + gravity * t * t;
                const tail = Math.max(0, t - ray.length);
                const behind = 1 - Math.exp(-2.65 * tail);
                const fade = opacity * Math.min(1, (life - t) * 1.6);
                ctx.strokeStyle = ray.tint.color;
                ctx.globalAlpha = fade * (0.16 + 0.44 * shimmer);
                ctx.lineWidth = 1.4 - t * 0.5;
                ctx.beginPath();
                ctx.moveTo(x + dx * behind, y + dy * behind + gravity * tail * tail);
                ctx.lineTo(px, py);
                ctx.stroke();
                glow(ray.tint, px, py, 7 + 11 * shimmer, fade * shimmer);
                for (let i = 1; i <= 4; i++) {
                    const age = t - i * ray.length * 0.27;
                    if (age < 0) break;
                    const dist = 1 - Math.exp(-2.65 * age);
                    ctx.globalAlpha = fade * (1 - i * 0.17) * shimmer;
                    ctx.fillRect(x + dx * dist + 2 * Math.cos(phase * i),
                        y + dy * dist + gravity * age * age + 2 * Math.sin(phase * i), 1.4, 1.4);
                }
            }

            // A drifting ember breaks away from each trail and lingers after it fades.
            const drift = t - shed;
            if (drift > 0 && drift < 1) {
                const distance = 1 - Math.exp(-2.65 * shed) + drift * 0.09;
                const px = x + dx * distance + Math.sin(phase) * drift * 7;
                const py = y + dy * distance + gravity * (t * t + drift * drift);
                glow(ivory, px, py, 9, opacity * shimmer * (1 - drift));
            }
        }
    }

    function draw(now) {
        const still = reduced.matches;
        ctx.clearRect(0, 0, innerWidth, innerHeight);
        for (let i = shells.length - 1; i >= 0; i--) {
            const item = shells[i];
            const age = (now - item.time) / 1000;
            if (age >= (still ? 0.75 : 2.15)) {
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

    function burst(x, y, power = 0) {
        const now = start();
        const heart = power >= 1;
        const radius = size * (heart ? 1.42 : random(0.9, 1.2) + power * 0.36);
        const tint = heart ? rose : palette[Math.floor(Math.random() * palette.length)];
        shell(x, y, now, radius, tint, { heart });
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
            [0, 0.18, portrait ? 0.19 : 0.31, 1, gold],
            [550, 0.82, portrait ? 0.21 : 0.25, 1.1, peach],
            [950, 0.84, sideY, 0.62, ivory], [1350, 0.16, sideY, 0.72, ice],
            [1850, 0.5, 0.12, 0.82, ivory], [2450, 0.14, 0.24, 1.2, gold],
            [2600, 0.86, portrait ? 0.23 : 0.33, 1.15, gold],
        ];
        for (const [delay, x, y, scale, tint] of sequence) {
            if (reduced.matches && delay > 550) break;
            shell(x * innerWidth, y * innerHeight, now + (reduced.matches ? 0 : delay),
                size * scale, tint, { launch: delay > 0 });
        }
        if (reduced.matches) return;
        confetti = Array.from({ length: Math.min(65, innerWidth / 14) }, () => ({
            time: now + random(0, 1900), x: Math.random() * innerWidth,
            duration: random(2200, 2850), phase: random(0, 6.28),
        }));
    }

    window.fireworks = { burst, show, writeYear, charge, trace, release, fountain, stopFountain, swirl, clear };
})();
