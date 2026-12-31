// The midnight show: about a minute of 3D fireworks set to "Auld Lang Syne" (traditional).
// Every star's flight is a formula solved on the GPU, so thousands can fly at once.
(() => {
    const random = (low, high) => low + Math.random() * (high - low);
    const pick = list => list[Math.floor(Math.random() * list.length)];
    // The names match fireworks.tints, which color the light on the snow and the lake.
    const colors = {
        gold: [1, .6, .2], ivory: [1, .88, .66], peach: [1, .42, .22], ice: [.3, .68, 1],
        rose: [1, .2, .36], mint: [.22, 1, .6], violet: [.62, .36, 1],
    };
    const bright = ['peach', 'ice', 'rose', 'mint', 'violet'];

    // ---------- Stars ----------
    const FLOATS = 20;
    const CAPACITY = 60000;
    const DEPTH = 1500; // Distance of the viewer, for perspective.
    let canvas, gl, ribbons, heads, buffer, scaleDpr;
    let running = false;
    let counting = false;
    let frame = 0;
    let zero = 0;
    let previous = 0;
    let pace = 16;
    let quality = 1;
    let cursor = 0;
    let groups = [];
    let lamps = [];
    let cues = [];
    let next = 0;

    const flight = `#version 300 es
        layout(location=0) in vec4 a; // birth, life, trail, twinkle
        layout(location=1) in vec4 b; // origin, drag, gravity
        layout(location=2) in vec4 c; // velocity, width
        layout(location=3) in vec4 d; // first color, phase
        layout(location=4) in vec4 e; // second color, glow size
        uniform vec2 view;
        uniform float now, dpr, segments;
        out vec3 color;
        out vec2 spot;
        vec2 place(float t) {
            float gone = (1. - exp(-b.z * t)) / b.z;
            vec3 p = vec3(c.xyz * gone);
            p.y += b.w * (t - gone) / b.z;
            return b.xy + p.xy / (1. + p.z / ${DEPTH}.);
        }
        vec4 clip(vec2 p) { return vec4(p.x / view.x * 2. - 1., 1. - p.y / view.y * 2., 0, 1); }
        vec3 shine(float age) {
            float part = clamp(age / a.y, 0., 1.);
            vec3 tint = mix(d.rgb, e.rgb, smoothstep(.36, .5, part));
            tint = mix(vec3(1., .95, .85), tint, smoothstep(0., .14, part));
            float light = 1. - smoothstep(.62, 1., part);
            float flicker = step(.45, fract(sin(floor(now * 17. + d.w * 9.) * 12.9898 + d.w * 78.233) * 43758.5453));
            float start = a.w > 1.5 ? 0. : .5;
            if (a.w > .5) light = mix(light, flicker * 1.7 * (1. - smoothstep(.85, 1., part)), smoothstep(start, start + .2, part));
            return tint * light;
        }`;
    const ribbonShader = flight + `
        void main() {
            float age = now - a.x;
            color = vec3(0); spot = vec2(0); gl_Position = vec4(2, 2, 0, 1);
            if (age <= 0. || age >= a.y + a.z || a.z <= 0.) return;
            float along = float(gl_VertexID >> 1) / segments;
            float head = min(age, a.y);
            float t = mix(min(head, max(0., age - a.z)), head, along);
            vec2 p = place(t);
            vec2 ahead = place(t + .012) - place(max(0., t - .012));
            float len = length(ahead);
            vec2 normal = len > .0001 ? vec2(-ahead.y, ahead.x) / len : vec2(0, 1);
            float side = float(gl_VertexID & 1) * 2. - 1.;
            float width = max(c.w * (.35 + .65 * along), .9 / dpr);
            gl_Position = clip(p + normal * side * width);
            float ember = 1. - max(0., age - a.y) / a.z;
            color = shine(min(age, a.y * .8)) * mix(.25, 1., smoothstep(0., .3, age)) * along * along * ember * ember * 1.5;
            spot = vec2(0, side);
        }`;
    const headShader = flight + `
        void main() {
            float age = now - a.x;
            color = vec3(0); spot = vec2(0); gl_Position = vec4(2, 2, 0, 1);
            if (age <= 0. || age >= a.y) return;
            spot = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
            gl_Position = clip(place(age) + spot * e.w);
            // Newborn stars share one point, so they start dim. Only flashes, which leave no trail, start bright.
            color = shine(age) * (a.z > 0. ? mix(.05, 1., smoothstep(.02, .4, age)) : 1.);
        }`;
    const ribbonPaint = `#version 300 es
        precision mediump float;
        in vec3 color; in vec2 spot; out vec4 ink;
        void main() { ink = vec4(color * (1. - spot.y * spot.y), 0); }`; // Zero alpha adds light to the page.
    const headPaint = `#version 300 es
        precision mediump float;
        in vec3 color; in vec2 spot; out vec4 ink;
        void main() {
            float r = dot(spot, spot);
            if (r > 1.) discard;
            float soft = (1. - r) * (1. - r);
            ink = vec4(color * soft * .55 + (color + .14 * max(color.r, max(color.g, color.b))) * exp(-r * 26.), 0);
        }`;

    function program(vertex, fragment) {
        const result = gl.createProgram();
        for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
            const shader = gl.createShader(type);
            gl.shaderSource(shader, source);
            gl.compileShader(shader);
            gl.attachShader(result, shader);
        }
        gl.linkProgram(result);
        if (!gl.getProgramParameter(result, gl.LINK_STATUS)) return null;
        const at = name => gl.getUniformLocation(result, name);
        return { result, view: at('view'), now: at('now'), dpr: at('dpr'), segments: at('segments') };
    }

    function open() {
        canvas = document.createElement('canvas');
        canvas.setAttribute('aria-hidden', 'true');
        // In front of the painting, behind the golden year.
        canvas.style.cssText = 'position:fixed;inset:0;width:100%;height:100%;z-index:-1;pointer-events:none';
        gl = canvas.getContext('webgl2', { antialias: false, depth: false, premultipliedAlpha: true });
        if (!gl) return false;
        ribbons = program(ribbonShader, ribbonPaint);
        heads = program(headShader, headPaint);
        if (!ribbons || !heads) return false;
        buffer = gl.createBuffer();
        gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
        gl.bufferData(gl.ARRAY_BUFFER, CAPACITY * FLOATS * 4, gl.DYNAMIC_DRAW);
        for (let i = 0; i < 5; ++i) {
            gl.enableVertexAttribArray(i);
            gl.vertexAttribDivisor(i, 1);
        }
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        canvas.addEventListener('webglcontextlost', stop);
        document.body.append(canvas);
        return true;
    }

    // Sends stars that are born together to the GPU.
    function emit(stars) {
        if (!stars.length || !gl) return;
        const data = new Float32Array(stars.length * FLOATS);
        const small = Math.max(.6, Math.min(1, unit() / 720)); // Light must not pile up on a phone.
        let end = 0;
        stars.forEach((s, i) => {
            const one = s.color;
            const two = s.fade ?? one;
            data.set([
                s.t, s.life, s.trail ?? 0, s.twinkle ?? 0, s.x, s.y, s.drag ?? 2.1, s.g ?? 60,
                s.vx ?? 0, s.vy ?? 0, s.vz ?? 0, (s.width ?? 1.5) * small, ...one.map(v => v * small), Math.random() * 10, ...two.map(v => v * small), (s.glow ?? 9) * small,
            ], i * FLOATS);
            end = Math.max(end, s.t + s.life + (s.trail ?? 0));
        });
        if (cursor + stars.length > CAPACITY) cursor = 0;
        gl.bufferSubData(gl.ARRAY_BUFFER, cursor * FLOATS * 4, data);
        groups.push({ offset: cursor, count: stars.length, end });
        cursor += stars.length;
    }

    // The same flight formula as the shader.
    function place(s, t) {
        const drag = s.drag ?? 2.1;
        const gone = (1 - Math.exp(-drag * t)) / drag;
        const depth = 1 + (s.vz ?? 0) * gone / DEPTH;
        return {
            x: s.x + (s.vx ?? 0) * gone / depth,
            y: s.y + ((s.vy ?? 0) * gone + (s.g ?? 60) * (t - gone) / drag) / depth,
        };
    }

    // Evenly spread directions on a sphere.
    function sphere(count) {
        const turn = Math.random() * 6.28;
        return Array.from({ length: Math.round(count) }, (_, i, { length } = { length: Math.round(count) }) => {
            const z = 1 - 2 * (i + .5) / length;
            const r = Math.sqrt(1 - z * z);
            const angle = turn + i * 2.39996;
            return [r * Math.cos(angle), z, r * Math.sin(angle)];
        });
    }

    const unit = () => Math.min(innerWidth * 1.15, innerHeight);
    // Everything is fired from the two fountains, left and right.
    const muzzle = x => window.specials.nozzles()[x < innerWidth / 2 ? 0 : 1];

    // Flashes that come together share their light, so the screen never turns white.
    let flashes = [];
    function flash(t, x, y, radius, tint) {
        flashes = flashes.filter(at => Math.abs(at - t) < .5);
        const share = .4 / (1 + flashes.length * .7);
        flashes.push(t);
        emit([{ t, x, y, life: .5, color: colors[tint].map(v => v * share), glow: radius * 1.5, g: 0 }]);
        lamps.push({ t, x, y, tint, power: Math.min(1.3, radius / (unit() * .24)) });
    }

    function ball(t, x, y, radius, count, look) {
        const drag = look.drag ?? 2.1;
        return sphere(count * quality).map(([dx, dy, dz]) => {
            const v = radius * drag * random(.93, 1.05);
            return { t, x, y, vx: dx * v, vy: dy * v, vz: dz * v, ...look, life: look.life * random(.9, 1.2) };
        });
    }

    const kinds = {
        // A crisp sphere that changes color in flight, around a bright heart.
        peony(t, x, y, r, tint, second) {
            emit([
                ...ball(t, x, y, r, 230, { life: 2.1, trail: .32, color: colors[tint], fade: colors[second], g: 55, glow: 10 }),
                ...ball(t, x, y, r * .45, 70, { life: 1.7, trail: .2, color: colors.ivory, g: 45, glow: 9, twinkle: 1 }),
            ]);
        },
        // Long fine rays.
        mum(t, x, y, r, tint, second) {
            emit(ball(t, x, y, r * 1.1, 300, {
                life: 2.5, trail: .85, color: colors[tint], fade: colors[second], g: 70, glow: 7, twinkle: 1, width: 1.3,
            }));
        },
        // Gold that hangs in the sky and pours down.
        willow(t, x, y, r) {
            emit(ball(t, x, y, r * 1.2, 290, {
                life: 4.4, trail: 1.7, color: colors.gold, fade: [1, .72, .36], g: 115, glow: 6, twinkle: 1, drag: 1.7, width: 1.4,
            }));
        },
        // A planet with a tilted ring.
        saturn(t, x, y, r, tint, second) {
            const stars = ball(t, x, y, r * .55, 150, { life: 2.2, trail: .2, color: colors[tint], g: 40, glow: 9 });
            const roll = random(-.6, .6);
            const count = Math.round(130 * quality);
            for (let i = 0; i < count; ++i) {
                const a = i / count * 6.283;
                const flat = Math.sin(a) * .3;
                const v = r * 1.25 * 2.1;
                stars.push({
                    t, x, y, vx: (Math.cos(a) * Math.cos(roll) - flat * Math.sin(roll)) * v,
                    vy: (Math.cos(a) * Math.sin(roll) + flat * Math.cos(roll)) * v, vz: Math.sin(a) * v,
                    life: 2.3, trail: .3, color: colors[second], g: 40, glow: 10,
                });
            }
            emit(stars);
        },
        heart(t, x, y, r) {
            const stars = [];
            const count = Math.round(170 * quality);
            for (const [size, tint] of [[1, 'rose'], [.62, 'ivory']]) {
                for (let i = 0; i < count * size; ++i) {
                    const a = i / (count * size) * 6.283;
                    const v = r * size * 2.1 / 16;
                    stars.push({
                        t, x, y, vx: 16 * Math.sin(a) ** 3 * v, vz: random(-60, 60),
                        vy: -(13 * Math.cos(a) - 5 * Math.cos(2 * a) - 2 * Math.cos(3 * a) - Math.cos(4 * a) + 2) * v,
                        life: 2.6, trail: .22, color: colors[tint], g: 26, glow: 10, twinkle: 1,
                    });
                }
            }
            emit(stars);
        },
        // Every star splits into a cross.
        crossette(t, x, y, r, tint, second) {
            const stars = ball(t, x, y, r * .8, 34, { life: .75, trail: .5, color: colors[tint], g: 30, glow: 10, width: 2.2 });
            for (const star of [...stars]) {
                const from = place(star, star.life);
                const turn = Math.random() * 1.57;
                for (let arm = 0; arm < 4; ++arm) {
                    const a = turn + arm * 1.5708;
                    const v = r * .34 * 2.6;
                    stars.push({
                        t: t + star.life, ...from, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 2.6,
                        life: 1.1, trail: .4, color: colors[second], g: 60, glow: 9,
                    });
                }
            }
            emit(stars);
        },
        // A burst whose stars all burst again.
        thousand(t, x, y, r, tint, second) {
            const stars = ball(t, x, y, r, 22, { life: .85, trail: .5, color: colors.gold, g: 30, glow: 9, width: 2 });
            for (const star of [...stars]) {
                const from = place(star, star.life);
                stars.push(...ball(t + star.life + random(0, .35), from.x, from.y, r * .27, 34, {
                    life: 1.2, trail: .16, color: colors[pick([tint, second])], g: 50, glow: 8, twinkle: 1,
                }));
            }
            emit(stars);
            sound.crackle(t + 1, .5);
        },
        // White stars that blink like cameras.
        strobe(t, x, y, r) {
            emit(ball(t, x, y, r, 170, { life: 3.6, trail: .05, color: [.85, .93, 1], g: 34, glow: 10, twinkle: 2, drag: 1.6 }));
            sound.crackle(t + .5, .7);
        },
        palm(t, x, y, r, tint) {
            const stars = ball(t, x, y, r * 1.15, 26, { life: 2.3, trail: .9, color: colors.gold, fade: colors[tint], g: 130, glow: 15, width: 3.6 });
            for (const star of [...stars]) {
                for (let i = 0; i < 9 * quality; ++i) {
                    const age = random(.15, 1.6);
                    stars.push({
                        t: t + age, ...place(star, age), vx: random(-40, 40), vy: random(-30, 30),
                        life: random(.4, .9), trail: .12, color: colors.ivory, g: 90, glow: 5, twinkle: 1,
                    });
                }
            }
            emit(stars);
        },
    };

    const RISE = 1.15;
    // A comet from a fountain that arrives at (x, y) at time t, shedding sparks on the way.
    function comet(t, from, x, y, tint, { rise = RISE, width = 2.4, linger = 0 } = {}) {
        const drag = 1.5;
        const reach = (1 - Math.exp(-drag * rise)) / drag;
        const star = {
            t: t - rise, ...from, vx: (x - from.x) / reach, vy: (y - from.y) / reach,
            drag, g: 0, life: rise + linger, trail: .42, color: colors[tint], glow: 15, width,
        };
        const stars = [star];
        for (let i = 0; i < 26 * quality; ++i) {
            const age = random(0, rise);
            stars.push({
                t: star.t + age, ...place(star, age), vx: random(-16, 16), vy: random(-10, 30),
                life: random(.3, .9), color: colors.gold, g: 70, glow: 4.5, twinkle: 1,
            });
        }
        emit(stars);
    }

    // Fire thrown up from a fountain in a cone.
    function mine(t, from, height, tint, lean = 0) {
        const stars = [];
        for (let i = 0; i < 70 * quality; ++i) {
            const a = lean + random(-.24, .24);
            const v = height * random(.45, 1.1) * 1.9;
            stars.push({
                t, ...from, vx: Math.sin(a) * v, vy: -Math.cos(a) * v, drag: 1.5, g: 190,
                life: random(1.1, 1.9), trail: .35, color: colors.gold, fade: colors[tint], glow: 6, twinkle: 1,
            });
        }
        emit(stars);
        lamps.push({ t, x: from.x, y: from.y - height * .3, tint, power: .7 });
    }

    // A golden curtain across the sky.
    function curtain(t, seconds) {
        const y = innerHeight * .13;
        for (let part = 0; part < seconds; part += .25) {
            cue(t + part, () => {
                const stars = [];
                for (let i = 0; i < Math.min(130, innerWidth / 9) * quality; ++i) {
                    const x = innerWidth * random(.04, .96);
                    stars.push({
                        t: t + part + random(0, .25), x, y: y + Math.sin(x / innerWidth * 3.14) * -innerHeight * .05,
                        vx: random(-8, 8), vy: random(0, 40), drag: .8, g: innerHeight * .34,
                        life: random(1.3, 2.3), trail: .4, color: colors.gold, fade: colors.ivory, glow: 5, width: 1.2, twinkle: 1,
                    });
                }
                emit(stars);
                if (!(part % 1)) lamps.push({ t: t + part, x: innerWidth * random(.2, .8), y: innerHeight * .4, tint: 'gold', power: .8 });
            });
        }
    }

    // ---------- Sound ----------
    let audio, master, echo, noise, clicks, lastBoom = 0;
    const live = () => audio?.state === 'running';
    const clock = t => Math.max(audio.currentTime, audio.currentTime + t - (performance.now() - zero) / 1000);

    function openAudio(on) {
        if (!audio) {
            const Context = window.AudioContext ?? window.webkitAudioContext;
            if (!Context) return;
            audio = new Context();
            const limiter = audio.createDynamicsCompressor();
            limiter.connect(audio.destination);
            master = audio.createGain();
            master.connect(limiter);
            const fill = (seconds, sample) => {
                const result = audio.createBuffer(1, seconds * audio.sampleRate, audio.sampleRate);
                const data = result.getChannelData(0);
                for (let i = 0; i < data.length; ++i) data[i] = sample(i / audio.sampleRate);
                return result;
            };
            noise = fill(2, () => random(-1, 1));
            clicks = fill(2, t => (Math.random() < .0016 * (1 - t / 2) ? random(-1, 1) : 0));
            // The mountains answer.
            echo = audio.createConvolver();
            echo.buffer = fill(2.8, t => random(-1, 1) * Math.exp(-t * 2.1));
            const wet = audio.createGain();
            wet.gain.value = .5;
            echo.connect(wet).connect(master);
        }
        master.gain.value = on ? .55 : 0;
        audio.resume().catch(() => {}); // Before the first tap, browsers keep the page silent.
    }

    function voice(when, peak, seconds, attack = .004) {
        const gain = audio.createGain();
        gain.gain.setValueAtTime(.0001, when);
        gain.gain.exponentialRampToValueAtTime(peak, when + attack);
        gain.gain.exponentialRampToValueAtTime(.0001, when + seconds);
        gain.connect(master);
        gain.connect(echo);
        return gain;
    }
    function tone(type, pitch, when, seconds, out) {
        const osc = audio.createOscillator();
        osc.type = type;
        osc.frequency.setValueAtTime(pitch, when);
        osc.connect(out);
        osc.start(when);
        osc.stop(when + seconds);
        return osc;
    }
    function hiss(source, when, seconds, out) {
        const player = audio.createBufferSource();
        player.buffer = source;
        player.connect(out);
        player.start(when, 0, seconds);
        return player;
    }
    const sound = {
        boom(t, size) {
            if (!live() || t - lastBoom < .07) return;
            lastBoom = t;
            const when = clock(t);
            const low = audio.createBiquadFilter();
            low.frequency.setValueAtTime(1400, when);
            low.frequency.exponentialRampToValueAtTime(70, when + .7);
            low.connect(voice(when, .5 * size, 1));
            hiss(noise, when, 1, low);
            tone('sine', 95, when, .8, voice(when, .8 * size, .75)).frequency.exponentialRampToValueAtTime(30, when + .5);
        },
        crackle(t, size) {
            if (live()) hiss(clicks, clock(t), 2, voice(clock(t), .7 * size, 2));
        },
        whistle(t) {
            if (!live()) return;
            const when = clock(t);
            tone('sine', random(700, 900), when, 1, voice(when, .018, 1, .3)).frequency.exponentialRampToValueAtTime(random(1700, 2300), when + 1);
        },
        drum(t, size) {
            if (!live()) return;
            const when = clock(t);
            tone('sine', 150, when, .4, voice(when, .7 * size, .4)).frequency.exponentialRampToValueAtTime(48, when + .22);
        },
        snare(t, size) {
            if (!live()) return;
            const when = clock(t);
            const high = audio.createBiquadFilter();
            high.type = 'highpass';
            high.frequency.value = 1400;
            high.connect(voice(when, .02 + .2 * size, .11));
            hiss(noise, when, .11, high);
        },
        // A low string that climbs all the way to midnight, and stops just before it.
        tension(t, seconds) {
            if (!live()) return;
            const when = clock(t);
            const end = when + seconds - .06;
            const gain = audio.createGain();
            gain.gain.setValueAtTime(.004, when);
            gain.gain.exponentialRampToValueAtTime(.13, end - .02);
            gain.gain.linearRampToValueAtTime(0, end);
            const soft = audio.createBiquadFilter();
            soft.frequency.setValueAtTime(260, when);
            soft.frequency.exponentialRampToValueAtTime(3600, end);
            soft.connect(gain).connect(master);
            for (const pitch of [65.41, 65.9, 98, 130.8]) {
                tone('sawtooth', pitch, when, seconds, soft).frequency.exponentialRampToValueAtTime(pitch * 2, end);
            }
        },
        // Air rushing in before midnight.
        rise(t, size) {
            if (!live()) return;
            const when = clock(t);
            const band = audio.createBiquadFilter();
            band.type = 'bandpass';
            band.Q.value = 2;
            band.frequency.setValueAtTime(300, when);
            band.frequency.exponentialRampToValueAtTime(3200, when + .9);
            band.connect(voice(when, .3 * size, 1, .8));
            hiss(noise, when, 1, band);
        },
        bell(t, pitch, seconds, size) {
            if (!live()) return;
            const when = clock(t);
            for (const [ratio, gain, ring] of [[1, .2, 1], [2, .09, .7], [3.01, .045, .45], [4.2, .025, .25]]) {
                const length = (seconds + 1.4) * ring;
                tone('sine', pitch * ratio, when, length, voice(when, gain * size, length));
            }
        },
        chord(t, pitches, seconds, size) {
            if (!live()) return;
            const when = clock(t);
            for (const pitch of pitches) {
                const soft = audio.createBiquadFilter();
                soft.frequency.value = 900 + 700 * size;
                soft.connect(voice(when, .05 * size, seconds * 1.35, seconds * .3));
                for (const detune of [-7, 7]) tone('sawtooth', pitch, when, seconds * 1.35, soft).detune.value = detune;
            }
        },
    };

    // ---------- Score ----------
    const cue = (t, run) => cues.push({ t, run });
    const BEAT = 60 / 76;
    const LEAD = 3; // The opening salvo, before the melody.
    const beat = b => LEAD + b * BEAT;
    const bar = (n, b = 1) => beat(4 * (n - 1) + b);
    const note = steps => 349.23 * 2 ** (steps / 12); // Steps above F.
    // Pairs of pitch and beats, starting with the upbeat.
    const melody = [
        -5, 1, 0, 1.5, 0, .5, 0, 1, 4, 1, 2, 1.5, 0, .5, 2, 1, 4, 1, 0, 1.5, 0, .5, 4, 1, 7, 1, 9, 3,
        9, 1, 7, 1.5, 4, .5, 4, 1, 0, 1, 2, 1.5, 0, .5, 2, 1, 4, 1, 0, 1.5, -3, .5, -3, 1, -5, 1, 0, 3,
        9, 1, 7, 1.5, 4, .5, 4, 1, 0, 1, 2, 1.5, 0, .5, 2, 1, 9, 1, 7, 1.5, 4, .5, 4, 1, 7, 1, 9, 3,
        12, 1, 7, 1.5, 4, .5, 4, 1, 0, 1, 2, 1.5, 0, .5, 2, 1, 4, 1, 0, 1.5, -3, .5, -3, 1, -5, 1, 0, 6,
    ];
    const F = [-24, -12, -5, 0, 4], C = [-29, -17, -8, -5, -2], Bb = [-31, -19, -7, -3, 2];
    const harmony = [F, C, F, Bb, F, C, Bb, F];

    function compose() {
        const { innerWidth: w, innerHeight: h } = window;
        const portrait = h > w;
        const u = unit() * (portrait ? .82 : 1);
        const shell = (t, x, y, size, kind, tint = 'gold', second = 'ivory', launch = true) => {
            const px = x * w;
            const py = y * h;
            size *= 1.2;
            if (launch) {
                cue(t - RISE, () => {
                    comet(t, muzzle(px), px, py, tint);
                    if (Math.random() < .4) sound.whistle(t - RISE);
                });
            }
            cue(t, () => {
                flash(t, px, py, u * size, tint);
                kinds[kind](t, px, py, u * size, tint, second);
                sound.boom(t, Math.min(1, .35 + size * 1.6));
            });
        };
        const mines = (t, places, height, tint) => cue(t, () => {
            places.forEach((x, i) => {
                const from = muzzle(x * w);
                mine(t, from, h * height, Array.isArray(tint) ? tint[i % tint.length] : tint, (x - from.x / w) * 2.2);
            });
            sound.boom(t, .5);
        });
        const fan = (t, x, from, to, count, tint, gap = 0) => {
            for (let i = 0; i < count; ++i) {
                const a = from + (to - from) * i / (count - 1);
                const at = t + i * gap;
                cue(at, () => {
                    const from = muzzle(x * w);
                    comet(at + .95, from, from.x + Math.sin(a) * h * .72, from.y - Math.cos(a) * h * .72, tint, { rise: .95, linger: .5 });
                    if (gap || !i) sound.boom(at, .28);
                });
            }
        };

        melody.reduce((at, value, i) => {
            if (i % 2) return at + value;
            const chorus = i >= melody.length / 2;
            cue(beat(at), () => {
                const length = melody[i + 1] * BEAT;
                sound.bell(beat(at), note(value + 12), length, 1);
                sound.bell(beat(at), note(value + (chorus ? 24 : 0)), length, chorus ? .45 : .6);
            });
            return at;
        }, 0);
        for (let n = 1; n <= 16; ++n) {
            const size = n < 9 ? .75 : n < 15 ? 1 : 1.3;
            const chord = harmony[(n - 1) % 8];
            cue(bar(n), () => sound.chord(bar(n), chord.map(note), 4 * BEAT * (n === 16 ? 2 : 1), size));
        }

        // Midnight: both fountains and the whole sky at once.
        mines(0, [.08, .22, .38, .62, .78, .92], .6, 'gold');
        for (const [x, y, size] of [[.5, .2, .42], [.18, .27, .34], [.82, .27, .34]]) shell(.02, x, y, size, 'mum', 'gold', 'ivory', false);
        shell(1.3, .33, .16, .28, 'peony', 'rose', 'gold');
        shell(1.45, .67, .16, .28, 'peony', 'ice', 'gold');
        shell(2.2, .1, .2, .3, 'willow');
        shell(2.3, .9, .2, .3, 'willow');

        // Bars 1 and 2: the two shores answer each other.
        for (let i = 0; i < 4; ++i) {
            fan(bar(1, 1 + i * 2), i % 2 ? .8 : .2, -.55, .55, 7, i % 2 ? 'ice' : 'gold');
            shell(bar(1, 2 + i * 2), i % 2 ? .22 : .78, .22 + .04 * i, .22, 'peony', bright[i], bright[(i + 2) % 5]);
        }
        // Bars 3 and 4: color, one on every beat, and two planets.
        [.5, .15, .85, .32, .68].forEach((x, i) =>
            shell(bar(3, 1 + i), x, [.15, .32, .3, .2, .22][i], .24, i % 2 ? 'mum' : 'peony', bright[i], bright[(i + 3) % 5]));
        shell(bar(4, 2), .22, .24, .27, 'saturn', 'gold', 'ice');
        shell(bar(4, 3), .78, .24, .27, 'saturn', 'violet', 'gold');
        // Bars 5 and 6: the fountains sway to the music.
        for (let i = 0; i < 24; ++i) {
            const at = bar(5) + i * BEAT / 3;
            cue(at, () => {
                const lean = Math.sin(i / 12 * 6.283) * .6;
                mine(at, muzzle(0), h * .5, bright[i % 5], lean);
                mine(at, muzzle(w), h * .5, bright[i % 5], -lean);
                sound.boom(at, .3);
            });
        }
        shell(bar(5, 3), .3, .2, .26, 'crossette', 'gold', 'rose');
        shell(bar(6, 1), .7, .2, .26, 'crossette', 'gold', 'mint');
        shell(bar(6, 3), .5, .15, .36, 'mum', 'ivory', 'ice');
        // Bars 7 and 8: a thousand flowers, then gold hangs over the held note.
        shell(bar(7, 1), .25, .25, .32, 'thousand', 'rose', 'violet');
        shell(bar(7, 3), .75, .25, .32, 'thousand', 'mint', 'ice');
        [.15, .5, .85].forEach((x, i) => shell(bar(8) + i * .12, x, i === 1 ? .13 : .22, .36, 'willow'));

        // Small shells keep the edges of the sky alive under the main ones.
        for (let i = 0; i < 100; ++i) {
            const at = bar(1) + i * BEAT / 1.5;
            if (at > bar(15)) break;
            shell(at + .1, i % 2 ? random(.02, .3) : random(.7, .98), random(.12, .46), random(.15, .23),
                pick(['peony', 'mum', 'crossette']), pick(bright), pick(['gold', ...bright]), i % 3 === 0);
        }

        // The chorus. Bars 9 and 10: hearts.
        shell(bar(9, 1), .22, .26, .26, 'heart', 'rose');
        shell(bar(9, 1.1), .78, .26, .26, 'heart', 'rose');
        shell(bar(9, 3), .5, .16, .28, 'saturn', 'rose', 'ivory');
        for (let i = 0; i < 4; ++i) {
            shell(bar(10, 1 + i), [.12, .88, .3, .7][i], [.2, .2, .3, .3][i], .24, 'peony', bright[(i + 1) % 5], 'gold');
            mines(bar(10, 1 + i), i % 2 ? [.1, .9] : [.35, .65], .45, bright[i]);
        }
        // Bars 11 and 12: camera flashes among palm trees.
        shell(bar(11, 1), .2, .26, .32, 'palm', 'mint');
        shell(bar(11, 2), .8, .26, .32, 'palm', 'peach');
        shell(bar(11, 3), .5, .18, .38, 'strobe', 'ice');
        shell(bar(12, 1), .15, .2, .3, 'strobe', 'ice');
        shell(bar(12, 1.5), .85, .2, .3, 'strobe', 'ice');
        shell(bar(12, 3), .5, .2, .34, 'palm', 'violet');
        // Bars 13 and 14: a curtain of gold, with color above it.
        curtain(bar(13), 6);
        for (let i = 0; i < 8; ++i) {
            shell(bar(13, 1 + i), [.5, .2, .8, .35, .65, .1, .9, .5][i], .14 + .05 * (i % 3), .25,
                ['mum', 'crossette', 'saturn', 'peony'][i % 4], bright[i % 5], bright[(i + 2) % 5]);
        }
        // Bar 15: faster and faster.
        for (let i = 0; i < 16; ++i) {
            const at = bar(15) + 4 * BEAT * (1 - (1 - i / 16) ** 1.5);
            shell(at, random(.06, .94), random(.1, .38), random(.2, .3),
                pick(['peony', 'mum', 'crossette', 'thousand', 'saturn']), pick(bright), pick(['gold', ...bright]), i % 2 === 0);
        }
        for (let i = 0; i < 4; ++i) mines(bar(15, 1 + i), [.1, .3, .7, .9], .35 + i * .08, bright);
        fan(bar(15, 3), .2, -.7, .9, 13, 'gold', .06);
        fan(bar(15, 3), .8, .7, -.9, 13, 'gold', .06);
        // Bar 16: everything.
        const end = bar(16);
        mines(end, [.04, .16, .28, .42, .58, .72, .84, .96], .7, ['gold', 'ivory']);
        for (const [x, y, size] of [[.5, .2, .5], [.16, .26, .4], [.84, .26, .4]]) shell(end, x, y, size, 'mum', 'gold', 'rose');
        for (let i = 0; i < 14; ++i) {
            shell(end + .35 + i * .17, i % 2 ? random(.55, .95) : random(.05, .45), random(.08, .36), random(.22, .34),
                pick(['peony', 'thousand', 'strobe', 'mum']), pick(bright), pick(bright), false);
        }
        // The last golden willows fill the sky and fall into the lake.
        [.5, .2, .8, .05, .95].forEach((x, i) => shell(end + 3 + i * .1, x, [.14, .18, .18, .28, .28][i], .5, 'willow'));
        cue(end + 3, () => sound.crackle(end + 4.6, 1));
        cue(end + 5, () => {
            const stars = Array.from({ length: Math.round(420 * quality) }, () => ({
                t: end + 5 + random(0, 5), x: random(0, w), y: random(-.05, .45) * h, vx: random(-12, 12), vy: 20,
                drag: 1, g: 36, life: random(2, 4), color: colors.gold, fade: colors.ivory, glow: 6, twinkle: 2,
            }));
            emit(stars);
        });
        cues.sort((a, b) => a.t - b.t);
    }

    // ---------- Running ----------
    function draw(stamp) {
        frame = requestAnimationFrame(draw);
        const now = (stamp - zero) / 1000;
        if (previous) pace += (Math.min(100, stamp - previous) - pace) * .06;
        previous = stamp;
        // A device that falls behind gets fewer stars and a smaller canvas.
        if (pace > 27 && quality > .4) {
            quality *= .7;
            pace = 16;
        }
        // Cues run a little early, so sound and light start exactly on time. After a hidden tab, missed ones are skipped.
        if (counting) cues = cues.slice(next).sort((a, b) => a.t - b.t), next = 0;
        while (next < cues.length && cues[next].t < now + .2) {
            const { t, run } = cues[next++];
            if (t > now - .4) run();
        }
        groups = groups.filter(group => group.end > now);
        if (!counting && next >= cues.length && !groups.length) return stop();

        const ratio = Math.min(devicePixelRatio || 1, 2, Math.sqrt(2600000 * quality / (innerWidth * innerHeight)));
        const width = Math.round(innerWidth * ratio);
        const height = Math.round(innerHeight * ratio);
        if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
        }
        gl.viewport(0, 0, width, height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT);
        const segments = quality < .7 ? 6 : 10;
        for (const [shader, vertices] of [[ribbons, segments * 2 + 2], [heads, 4]]) {
            gl.useProgram(shader.result);
            gl.uniform2f(shader.view, innerWidth, innerHeight);
            gl.uniform1f(shader.now, now);
            gl.uniform1f(shader.dpr, ratio);
            gl.uniform1f(shader.segments, segments);
            for (const { offset, count } of groups) {
                for (let i = 0; i < 5; ++i) gl.vertexAttribPointer(i, 4, gl.FLOAT, false, FLOATS * 4, (offset * FLOATS + i * 4) * 4);
                gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, vertices, count);
            }
        }
    }

    // Light that the bursts cast on the scenery, strongest first.
    function lights() {
        if (!running) return [];
        const now = (performance.now() - zero) / 1000;
        lamps = lamps.filter(lamp => now - lamp.t < 2.2);
        return lamps.map(({ t, x, y, tint, power }) => {
            const age = now - t;
            return { x, y, tint: window.fireworks.tints[tint], power: age < 0 ? 0 : Math.min(1, age * 14) * Math.exp(-1.9 * age) * power };
        }).filter(({ power }) => power > .03).sort((a, b) => b.power - a.power).slice(0, 7);
    }

    const unlock = () => audio?.resume().catch(() => {});

    // Points inside a number, relative to its middle. Drawn text may be read back, also from file://.
    function glyph(text, element) {
        const { fontSize, fontFamily, fontWeight } = getComputedStyle(element);
        const size = parseFloat(fontSize);
        const mask = document.createElement('canvas');
        const small = 160;
        mask.width = small * 1.6;
        mask.height = small * 1.1;
        const brush = mask.getContext('2d', { willReadFrequently: true });
        brush.font = `${fontWeight} ${small}px ${fontFamily}`;
        brush.textAlign = 'center';
        brush.textBaseline = 'middle';
        brush.fillText(text, mask.width / 2, mask.height / 2);
        const { data } = brush.getImageData(0, 0, mask.width, mask.height);
        const step = quality < .7 ? 5 : 4;
        const points = [];
        for (let y = 0; y < mask.height; y += step) {
            for (let x = 0; x < mask.width; x += step) {
                if (data[4 * (y * mask.width + x) + 3] > 128) {
                    points.push({ x: (x - mask.width / 2) * size / small, y: (y - mask.height / 2) * size / small });
                }
            }
        }
        return points;
    }

    // The last ten seconds: every number arrives with more light and more drums than the one before.
    // `second` is the length of one step.
    function count(number, soundOn, second = 1) {
        if (!running && !begin(soundOn)) return false;
        const now = (performance.now() - zero) / 1000;
        const { innerWidth: w, innerHeight: h } = window;
        const u = unit();
        const heat = Math.max(0, Math.min(1, (10 - number) / 9));
        const fast = second < .6; // Short steps overlap, so each one carries less light.
        const tint = number > 7 ? 'ice' : number > 5 ? 'violet' : number > 3 ? 'rose' : 'gold';
        const digit = document.getElementById('digit');
        const rect = digit.getBoundingClientRect();
        const center = { x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 };
        if (!counting) sound.tension(now, number * second);
        counting = true;

        // The number before shatters.
        if (number < 10) {
            emit(glyph(number + 1, digit).map(({ x, y }) => {
                const push = random(1.5, 5) + 2 * heat;
                return {
                    t: now, x: center.x + x, y: center.y + y, vx: x * push + random(-120, 120), vy: y * push + random(-160, 80),
                    vz: random(-900, 500), drag: 2.2, g: 260, life: random(.6, 1.3), trail: .1 + .1 * heat,
                    color: colors[tint], fade: colors.gold, glow: random(6, 11), width: 1.8, twinkle: 1,
                };
            }).filter((_, i) => !fast || i % 2));
        }
        // Rings of light leave the new one, first one, in the end three.
        const rings = [];
        for (let ring = 0; ring <= Math.floor(heat * 2.2); ++ring) {
            const rays = Math.round((80 + 90 * heat) * quality);
            for (let i = 0; i < rays; ++i) {
                const a = i / rays * 6.283 + ring * .02;
                const v = u * (.4 + .5 * heat) * 2.6;
                rings.push({
                    t: now + ring * .13 * second, ...center, vx: Math.cos(a) * v, vy: Math.sin(a) * v, drag: 2.6, g: 0,
                    life: .95 * second, trail: .14 + .2 * heat, color: colors[ring % 2 ? 'gold' : tint], glow: 7, width: 1.6,
                });
            }
        }
        emit(rings);

        const later = (part, run) => {
            const t = now + part * second;
            cue(t, () => counting && run(t));
        };
        const sides = run => [-1, 1].forEach(side => run(w / 2 + side * Math.min(w * .36, u * .72), h * .27, side));
        const pop = (t, kind, size, other = 'gold') => sides((x, y) => {
            flash(t, x, y, u * size, tint);
            kinds[kind](t, x, y, u * size, tint, other);
        });
        const jets = (t, height, lean = 0) => sides((x, y, side) => mine(t, muzzle(x), h * height, tint, side * lean));
        // Fountains keep the beat: once a second, then twice, then four times.
        const beats = fast || number > 6 ? 1 : number > 3 ? 2 : 4;
        for (let i = 0; i < beats; ++i) {
            later(i / beats, t => {
                jets(t, .26 + .4 * heat, (i % 2 ? -1 : 1) * .3 * heat);
                sound.drum(t, (i ? .45 : .8) * (.5 + .5 * heat));
            });
        }
        // Drum roll into midnight.
        if (number <= 2) for (let i = 0; i < (fast ? 5 : 12); ++i) later(i / (fast ? 5 : 12), t => sound.snare(t, (3 - number + i / 12) / 3));
        const show = {
            9: ['peony', .15], 8: ['mum', .17], 7: ['saturn', .17], 6: ['crossette', .2], 5: ['peony', .22], 4: ['heart', .2],
        }[number];
        if (show && !(fast && number % 2)) pop(now, ...show);
        // More and more shells fill the edges of the sky.
        for (let i = 0; i < (number > 3 ? fast ? 1 : Math.floor((10 - number) / 1.5) : 0); ++i) {
            later(.25 + i * .16, t => {
                const x = w * (i % 2 ? random(.03, .27) : random(.73, .97));
                const y = h * random(.1, .45);
                const size = u * random(.1, .16);
                flash(t, x, y, size, tint);
                kinds[pick(['peony', 'mum'])](t, x, y, size, pick(bright), 'gold');
            });
        }
        if (number <= 3) {
            // The sky holds its breath: light rushes from everywhere into the number.
            const gather = [];
            for (let i = 0; i < (450 + (3 - number) * 350) * quality; ++i) {
                const a = random(0, 6.283);
                const far = Math.hypot(w, h) * random(.25, .62);
                const life = random(.35, .6) * second;
                gather.push({
                    t: now + random(0, .5) * second, x: center.x + Math.cos(a) * far, y: center.y + Math.sin(a) * far,
                    vx: -Math.cos(a) * far / life, vy: -Math.sin(a) * far / life, drag: .05, g: 0, life, trail: .15,
                    color: colors[pick(['gold', 'ivory', 'peach', 'rose'])], glow: 6, width: 1.6,
                });
            }
            emit(gather);
            if (!fast || number === 3) sound.rise(now, .5 + (3 - number) * .35);
        }
        lamps.push({ t: now, ...center, tint, power: .4 + .8 * heat });
        sound.boom(now, .4 + .6 * heat);
        sound.bell(now, note([12, 12, 11, 9, 7, 7, 5, 4, 2, 0][number - 1]), .6, .5 + .5 * heat);
        return true;
    }

    function begin(soundOn) {
        if (!open()) {
            canvas.remove();
            return false;
        }
        running = true;
        zero = performance.now();
        previous = 0;
        pace = 16;
        quality = matchMedia('(pointer: coarse)').matches ? .6 : 1;
        lastBoom = -1;
        openAudio(soundOn);
        for (const type of ['pointerup', 'keydown']) addEventListener(type, unlock);
        frame = requestAnimationFrame(draw);
        return true;
    }

    function start(soundOn) {
        // The countdown already has the sky open. A replay starts clean.
        if (!counting) stop();
        if (!running && !begin(soundOn)) return false;
        counting = false;
        groups = [];
        lamps = [];
        flashes = [];
        cues = [];
        next = cursor = 0;
        lastBoom = -1;
        zero = performance.now();
        compose();
        return true;
    }

    function stop() {
        if (!running) return;
        running = counting = false;
        cancelAnimationFrame(frame);
        canvas.remove();
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        gl = null;
        groups = [];
        lamps = [];
        cues = [];
        next = cursor = 0;
        for (const type of ['pointerup', 'keydown']) removeEventListener(type, unlock);
        // Let the last echo fade.
        setTimeout(() => running || audio?.suspend(), 4000);
    }

    window.midnightShow = {
        start, stop, count, lights,
        get running() { return running; },
        sound(on) { if (master) master.gain.value = on ? .55 : 0; },
    };
})();
