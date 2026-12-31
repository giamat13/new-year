// Fireworks with their own movement, each started in its own way (see countdown.js).
(() => {
    const canvas = document.createElement('canvas');
    canvas.setAttribute('aria-hidden', 'true');
    canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:1;pointer-events:none';
    document.body.append(canvas);
    const ctx = canvas.getContext('2d');
    const tau = Math.PI * 2;
    const random = (from, to) => from + Math.random() * (to - from);
    let parts = [];
    let frame = 0;
    let previous = 0;

    // A part is a moving spark, or anything with its own draw or step.
    function add(part) {
        if (parts.length > 1400) return;
        parts.push({ x: 0, y: 0, vx: 0, vy: 0, g: 0, drag: 0, age: 0, life: 1, size: 2, color: '#fff', ...part });
        if (!frame) {
            previous = performance.now();
            frame = requestAnimationFrame(tick);
        }
    }

    function line(x1, y1, x2, y2, color, width) {
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);
        ctx.stroke();
    }
    function dot(x, y, radius, color) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x, y, radius, 0, tau);
        ctx.fill();
    }

    function tick(now) {
        const dt = Math.min(0.05, (now - previous) / 1000);
        previous = now;
        const dpr = Math.min(devicePixelRatio || 1, 2);
        if (canvas.width !== Math.round(innerWidth * dpr) || canvas.height !== Math.round(innerHeight * dpr)) {
            canvas.width = Math.round(innerWidth * dpr);
            canvas.height = Math.round(innerHeight * dpr);
        }
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        // Fade instead of clearing, so everything leaves a tail.
        ctx.globalCompositeOperation = 'destination-out';
        ctx.globalAlpha = 1;
        ctx.fillStyle = `rgba(0,0,0,${1 - Math.exp(-dt * 11)})`;
        ctx.fillRect(0, 0, innerWidth, innerHeight);
        ctx.globalCompositeOperation = 'lighter';
        ctx.lineCap = 'round';
        const alive = parts;
        parts = [];
        for (const part of alive) {
            part.age += dt;
            if (part.age < 0) { parts.push(part); continue; } // Waiting for its turn.
            if (part.age >= part.life) { part.end?.(part); continue; }
            const fromX = part.x;
            const fromY = part.y;
            const slow = Math.exp(-part.drag * dt);
            part.vx *= slow;
            part.vy = part.vy * slow + part.g * dt;
            part.x += part.vx * dt;
            part.y += part.vy * dt;
            part.step?.(part, dt);
            ctx.globalAlpha = Math.min(1, (part.life - part.age) * 2.5);
            if (part.draw) part.draw(part);
            else line(fromX, fromY, part.x, part.y + 0.1, part.color, part.size);
            parts.push(part);
        }
        ctx.globalAlpha = 1;
        if (parts.length) frame = requestAnimationFrame(tick);
        else {
            frame = 0;
            ctx.clearRect(0, 0, innerWidth, innerHeight);
        }
    }

    function sparks(x, y, count, speed, extra) {
        for (let i = 0; i < count; ++i) {
            const angle = random(0, tau);
            const v = random(speed * 0.3, speed);
            add({ x, y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v, drag: 1.6, g: 90, life: random(0.8, 1.5), ...extra });
        }
    }

    const scale = () => Math.min(innerWidth, innerHeight);

    // The mouths of the two painted fountains, left and right.
    const nozzles = () => ['leftFountain', 'rightFountain'].map(id => {
        const rect = document.getElementById(id).getBoundingClientRect();
        return { x: rect.left + rect.width * .49, y: rect.top + rect.height * .06 };
    });

    const effects = {
        // Eight comets fly out, and each one splits into a cross.
        crossette({ x, y }) {
            const speed = scale() * 0.55;
            for (let i = 0; i < 8; ++i) {
                const angle = i / 8 * tau;
                add({
                    x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, drag: 1.4, life: 0.6,
                    color: '#ffd36b', size: 5,
                    end: comet => {
                        for (let arm = 0; arm < 4; ++arm) {
                            const turn = angle + arm / 4 * tau + tau / 8;
                            add({
                                x: comet.x, y: comet.y, vx: Math.cos(turn) * speed * 0.6,
                                vy: Math.sin(turn) * speed * 0.6, drag: 2, life: 0.9, color: '#ff6b8b', size: 3,
                            });
                        }
                    },
                });
            }
        },
        // Seeds that let go of the flower and float off on the wind you swiped.
        dandelion({ x, y, dx = 100 }) {
            const wind = Math.sign(dx) || 1;
            for (let i = 0; i < 90; ++i) {
                const angle = random(0, tau);
                const reach = random(20, scale() * 0.4);
                add({
                    x, y, vx: Math.cos(angle) * reach * 2.5, vy: Math.sin(angle) * reach * 2.5, drag: 2.5,
                    life: random(3.5, 5.5), phase: random(0, tau),
                    step: (seed, dt) => {
                        if (seed.age < 0.8) return;
                        seed.x += (wind * 110 + Math.sin(seed.age * 3 + seed.phase) * 35) * dt;
                        seed.y -= 14 * dt;
                    },
                    draw: seed => {
                        for (let arm = 0; arm < 3; ++arm) {
                            const a = arm / 3 * Math.PI + seed.age;
                            line(seed.x - Math.cos(a) * 5, seed.y - Math.sin(a) * 5,
                                seed.x + Math.cos(a) * 5, seed.y + Math.sin(a) * 5, '#dff6ff', 0.8);
                        }
                        dot(seed.x, seed.y, 1.6, '#fff');
                    },
                });
            }
        },
        // A swarm of fireflies, each deciding for itself where to go.
        swarm({ x, y }) {
            for (let i = 0; i < 45; ++i) {
                add({
                    x, y, vx: random(-200, 200), vy: random(-200, 200), life: random(2.5, 4), size: 3,
                    color: Math.random() < 0.5 ? '#9dff4f' : '#4fffd0', turn: random(-8, 8),
                    step: (fly, dt) => {
                        fly.turn += random(-60, 60) * dt;
                        const angle = Math.atan2(fly.vy, fly.vx) + fly.turn * dt;
                        const speed = scale() * 0.3;
                        fly.vx = Math.cos(angle) * speed;
                        fly.vy = Math.sin(angle) * speed;
                    },
                });
            }
        },
        // A meteor falls along your swipe and splashes where it lands.
        meteor({ x, y }) {
            const landX = x;
            const landY = Math.max(innerHeight * 0.45, Math.min(innerHeight * 0.75, y));
            const fromX = landX - innerWidth * 0.4;
            const flight = 0.8;
            add({
                x: fromX, y: -40, vx: (landX - fromX) / flight, vy: (landY + 40) / flight, life: flight,
                draw: rock => {
                    line(rock.x - rock.vx * 0.09, rock.y - rock.vy * 0.09, rock.x, rock.y, '#ff8a2a', 12);
                    dot(rock.x, rock.y, 11, '#fff1c4');
                },
                end: rock => {
                    for (let i = 0; i < 130; ++i) {
                        const angle = random(Math.PI * 1.02, Math.PI * 1.98);
                        const v = random(80, scale() * 0.9);
                        add({
                            x: rock.x, y: rock.y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v * 0.8,
                            g: 620, drag: 0.6, life: random(0.8, 1.8), size: random(2, 4),
                            color: Math.random() < 0.6 ? '#ff7a1a' : '#ffd36b',
                        });
                    }
                },
            });
        },
        // A golden curtain pouring from the line you dragged.
        waterfall({ x, y, dx = scale() * 0.6 }) {
            const left = Math.min(x, x - dx);
            const width = Math.max(160, Math.abs(dx));
            add({
                life: 3.5, draw: () => {}, step: () => {
                    for (let i = 0; i < 9; ++i) {
                        add({
                            x: left + random(0, width), y: y + random(-3, 3), vy: random(10, 60), g: 260,
                            life: random(1.2, 2.2), size: 2, color: Math.random() < 0.8 ? '#ffc94d' : '#fff4cc',
                        });
                    }
                },
            });
        },
        // A trunk climbs from the lake and opens into fronds.
        palm({ x, y }) {
            const top = Math.min(y, innerHeight * 0.45);
            const bottom = innerHeight * 0.85;
            add({
                x, y: bottom, vy: (top - bottom) / 0.9, life: 0.9, color: '#c98a3a', size: 10,
                step: trunk => { if (Math.random() < 0.6) sparks(trunk.x, trunk.y, 1, 60, { color: '#ffb347' }); },
                end: trunk => {
                    for (let i = 0; i < 8; ++i) {
                        const angle = Math.PI * (0.95 + i / 7 * 1.1);
                        const v = scale() * random(0.55, 0.7);
                        add({
                            x: trunk.x, y: trunk.y, vx: Math.cos(angle) * v, vy: Math.sin(angle) * v,
                            g: 260, drag: 1.1, life: 1.9, color: '#5dff7a', size: 9,
                            step: frond => sparks(frond.x, frond.y, 1, 30,
                                { color: '#c8ff6a', size: 1.5, life: 0.6, g: 140 }),
                        });
                    }
                    sparks(trunk.x, trunk.y, 30, 130, { color: '#ffd36b', size: 3 });
                },
            });
        },
        // Snow over the whole sky.
        snow() {
            for (let i = 0; i < 130; ++i) {
                add({
                    age: -random(0, 3), x: random(0, innerWidth), y: -10, vy: random(70, 160),
                    life: 8, radius: random(3, 9), phase: random(0, tau),
                    step: (flake, dt) => { flake.x += Math.sin(flake.age * 2 + flake.phase) * 30 * dt; },
                    draw: flake => {
                        for (let arm = 0; arm < 3; ++arm) {
                            const a = arm / 3 * Math.PI + flake.age * 0.7;
                            const cos = Math.cos(a) * flake.radius;
                            const sin = Math.sin(a) * flake.radius;
                            line(flake.x - cos, flake.y - sin, flake.x + cos, flake.y + sin, '#bfe9ff', 1.2);
                        }
                    },
                });
            }
        },
        // Shockwaves ringing out from the circle you drew.
        ripple({ x, y, radius = 80 }) {
            ['#4fd8ff', '#8d7bff', '#ff6bd6', '#ffd36b', '#4fd8ff'].forEach((color, i) => {
                add({
                    age: -i * 0.28, x, y, life: 1.4,
                    draw: ring => {
                        ctx.strokeStyle = color;
                        ctx.lineWidth = 7 * (1 - ring.age / ring.life) + 1;
                        ctx.beginPath();
                        ctx.arc(ring.x, ring.y, radius * (0.2 + ring.age * 2.2), 0, tau);
                        ctx.stroke();
                    },
                });
            });
        },
        // Stars light one by one, join up, and burst.
        constellation({ x, y }) {
            const reach = scale() * 0.28;
            const stars = Array.from({ length: 8 }, (_, i) => ({
                x: x + (i / 7 - 0.5) * reach * 2.4 + random(-20, 20), y: y + random(-reach, reach) * 0.7,
            }));
            add({
                life: 3, draw: sky => {
                    const lit = Math.min(stars.length, Math.floor(sky.age * 5) + 1);
                    for (let i = 0; i < lit; ++i) {
                        const star = stars[i];
                        if (i) line(stars[i - 1].x, stars[i - 1].y, star.x, star.y, 'rgba(150,200,255,.5)', 1.2);
                        const glint = 6 + 4 * Math.sin(sky.age * 9 + i);
                        line(star.x - glint, star.y, star.x + glint, star.y, '#fff', 1.5);
                        line(star.x, star.y - glint, star.x, star.y + glint, '#fff', 1.5);
                        dot(star.x, star.y, 3, '#cfe4ff');
                    }
                },
                end: () => stars.forEach(star => sparks(star.x, star.y, 24, 200, { color: '#bcd8ff' })),
            });
        },
        // A spinning Catherine wheel.
        pinwheel({ x, y }) {
            add({
                x, y, life: 3.5, turn: 0,
                draw: wheel => dot(wheel.x, wheel.y, 7, '#fff'),
                step: (wheel, dt) => {
                    wheel.turn += dt * (6 + wheel.age * 4);
                    for (const [arm, color] of ['#ff4f7b', '#ffd36b', '#4fd8ff'].entries()) {
                        for (let i = 0; i < 2; ++i) {
                            const a = wheel.turn + arm / 3 * tau + random(-0.1, 0.1);
                            const v = random(180, 260);
                            add({
                                x: wheel.x, y: wheel.y, vx: -Math.sin(a) * v + Math.cos(a) * 90,
                                vy: Math.cos(a) * v + Math.sin(a) * 90, drag: 1.3, g: 80, life: 0.9, color, size: 3,
                            });
                        }
                    }
                },
            });
        },
        // Wheel click: a vortex swallows sparks and then lets them all go.
        vortex({ x, y }) {
            const reach = scale() * 0.35;
            for (let i = 0; i < 120; ++i) {
                const angle = random(0, tau);
                const from = random(reach * 0.4, reach);
                const color = ['#b06bff', '#4fd8ff', '#ff6bd6'][i % 3];
                add({
                    x: x + Math.cos(angle) * from, y: y + Math.sin(angle) * from, life: 1.5, color, size: 2.5,
                    step: spark => {
                        const left = 1 - spark.age / spark.life;
                        const turn = angle + spark.age * spark.age * 5;
                        spark.x = x + Math.cos(turn) * from * left;
                        spark.y = y + Math.sin(turn) * from * left;
                    },
                    end: () => sparks(x, y, 2, scale() * 0.7, { color, size: 3 }),
                });
            }
        },
        // Arrow up: both fountains shoot up to the sky.
        geyser() {
            add({
                life: 1.6, draw: () => {}, step: () => {
                    for (let i = 0; i < 10; ++i) {
                        const { x, y } = nozzles()[i % 2];
                        add({
                            x: x + random(-3, 3), y, vx: random(-70, 70),
                            vy: -innerHeight * random(0.8, 1.15), g: innerHeight * 0.85, life: random(1.4, 2), size: 3,
                            color: Math.random() < 0.5 ? '#6fe3ff' : '#e8fbff',
                        });
                    }
                },
            });
        },
        // Arrow down: a shower of falling stars.
        shower() {
            for (let i = 0; i < 24; ++i) {
                add({
                    age: -random(0, 1.5), x: random(0, innerWidth), y: -20, vx: -180, vy: random(420, 620),
                    life: random(0.8, 1.6), size: random(2, 4), color: Math.random() < 0.5 ? '#fff' : '#ffd36b',
                });
            }
        },
    };

    // In number-key order.
    const kinds = ['peony', 'crossette', 'dandelion', 'swarm', 'meteor', 'waterfall', 'palm', 'snow', 'ripple', 'constellation', 'pinwheel'];
    window.specials = {
        kinds,
        nozzles,
        play(kind, at = {}) {
            const place = { x: innerWidth * random(0.2, 0.8), y: innerHeight * random(0.2, 0.45), ...at };
            if (kind === 'peony') window.fireworks.burst(place.x, place.y);
            else effects[kind](place);
        },
    };
})();
