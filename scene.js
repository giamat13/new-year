(() => {
    const landscape = document.getElementById('landscape');
    const art = landscape.querySelector('picture img');
    const lake = document.getElementById('lake').getContext('2d');
    const flash = document.getElementById('flash').getContext('2d');
    const aurora = document.getElementById('aurora').getContext('2d');
    const air = document.getElementById('air').getContext('2d');
    const sky = document.getElementById('fireworks');
    const reduced = matchMedia('(prefers-reduced-motion: reduce)');
    const mask = document.createElement('canvas');
    const mirror = document.createElement('canvas').getContext('2d');

    // Open water in each painting, in image pixels, clear of the pier, trees and banks.
    // Chimneys, and the boat's waterline and width, use the same pixels.
    const waters = {
        wide: { top: 790, boat: [850, 128], chimneys: [[168, 665], [190, 725], [411, 722], [1496, 723]], shore: [
            [615, 799], [1266, 797], [1313, 801], [1528, 803], [1538, 823], [1492, 848], [1484, 880],
            [1408, 902], [1350, 941], [448, 941], [405, 925], [312, 912], [285, 905], [278, 872],
            [256, 860], [238, 862], [234, 844], [340, 842], [471, 844], [480, 823], [609, 820],
        ] },
        tall: { top: 1556, boat: [1652, 172], chimneys: [[89, 1442], [106, 1496], [279, 1494]], shore: [
            [434, 1560], [597, 1563], [710, 1567], [778, 1571], [774, 1588], [762, 1622], [728, 1677],
            [716, 1715], [666, 1725], [640, 1753], [566, 1781], [553, 1787], [327, 1787], [276, 1762],
            [208, 1740], [188, 1702], [170, 1683], [160, 1633], [148, 1611], [217, 1605], [327, 1614],
            [333, 1583], [428, 1581],
        ] },
    };
    let water;
    let top;
    let ready = false;

    function sprite(width, height, paint) {
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        paint(canvas.getContext('2d'));
        return canvas;
    }
    const soft = color => sprite(64, 64, brush => {
        const glow = brush.createRadialGradient(32, 32, 0, 32, 32, 32);
        glow.addColorStop(0, color);
        glow.addColorStop(.4, color + '60');
        glow.addColorStop(1, color + '00');
        brush.fillStyle = glow;
        brush.fillRect(0, 0, 64, 64);
    });
    const warmth = soft('#ffa23c');
    const puff = soft('#b9c6e6');

    const curtains = [['#1fe6a0', '#2b7dff'], ['#5dffb4', '#9a4dff'], ['#25cfd8', '#d14dff']].map(([low, high]) =>
        sprite(1, 64, brush => {
            const ray = brush.createLinearGradient(0, 0, 0, 64);
            ray.addColorStop(0, high + '00');
            ray.addColorStop(.45, high + '66');
            ray.addColorStop(.86, low + 'e0');
            ray.addColorStop(1, low + '00');
            brush.fillStyle = ray;
            brush.fillRect(0, 0, 1, 64);
        }));

    function load(name) {
        const image = new Image();
        image.src = `assets/${name}.webp`;
        return image;
    }
    const paperLantern = load('lantern');
    const boat = load('boat');

    function fill() {
        const { naturalWidth: width, naturalHeight: height } = art;
        if (!width) return;
        water = waters[width > height ? 'wide' : 'tall'];
        top = water.top;
        lake.canvas.width = mask.width = width;
        lake.canvas.height = mask.height = height - top;
        lake.canvas.style.top = top / height * 100 + '%';
        lake.canvas.style.height = (1 - top / height) * 100 + '%';
        mirror.canvas.width = width / 4;
        mirror.canvas.height = (height - top) / 2;
        const brush = mask.getContext('2d');
        // A soft shoreline hides where the moving water meets the painting.
        brush.shadowBlur = 6;
        brush.shadowColor = '#000';
        brush.shadowOffsetX = width * 2;
        brush.beginPath();
        for (const [x, y] of water.shore) brush.lineTo(x - width * 2, y - top);
        brush.fill();
        ready = true;
    }

    function drawLake(time, lights, box) {
        const { width, height } = lake.canvas;
        lake.globalCompositeOperation = 'copy';
        lake.globalAlpha = 1;
        lake.drawImage(art, 0, top, width, height, 0, 0, width, height);

        // The low resolution mirror softens the reflections as open water would.
        const { width: w, height: h } = mirror.canvas;
        const waterline = box.top + box.height * top / art.naturalHeight;
        mirror.setTransform(1, 0, 0, 1, 0, 0);
        mirror.globalAlpha = 1;
        mirror.clearRect(0, 0, w, h);
        mirror.globalCompositeOperation = 'lighter';
        mirror.setTransform(1, 0, 0, -1, 0, h);
        mirror.globalAlpha = .5;
        mirror.drawImage(aurora.canvas, 0, 0, w, h);
        if (lights.length) {
            const scale = sky.width / innerWidth;
            mirror.globalAlpha = 1;
            mirror.drawImage(sky, box.left * scale, 0, box.width * scale, waterline * scale, 0, 0, w, h);
        }
        mirror.setTransform(1, 0, 0, 1, 0, 0);
        const streak = (image, x, reach, alpha) => {
            mirror.globalAlpha = Math.min(1, alpha);
            mirror.drawImage(image, (x - box.left) / box.width * w - reach / 2, -h * .7, reach, h * 2);
        };
        for (const { x, tint, power } of lights) streak(tint.sprite, x, w * .12, power);
        for (const { x, size, fade } of lanterns) if (size) streak(warmth, x, w * size / box.width * 1.1, fade * .5);

        const step = 2;
        for (let y = 0; y < height; y += step) {
            // Waves grow longer and wider toward the viewer.
            const depth = y / height;
            const wave = 26 * Math.log(1 + depth * 9);
            const shift = (.6 + depth * 4) * (Math.sin(wave * 2.1 - time * 1.7) + .6 * Math.sin(wave * 4.7 + time * 2.3));
            lake.globalCompositeOperation = 'source-over';
            lake.globalAlpha = 1;
            lake.drawImage(art, 0, top + y, width, step, shift, y, width, step);
            lake.globalCompositeOperation = 'lighter';
            lake.globalAlpha = .34 * Math.max(0, Math.sin(wave * 3.3 - time * 2.1));
            lake.drawImage(art, 0, top + y, width, step, -shift * 1.6, y, width, step);
            lake.globalAlpha = .62 + .38 * Math.sin(wave * 5.3 - time * 3);
            lake.drawImage(mirror.canvas, 0, y / 2, width / 4, step / 2, shift * 3, y, width, step);
        }
        lake.globalCompositeOperation = 'destination-in';
        lake.globalAlpha = 1;
        lake.drawImage(mask, 0, 0);
    }

    // Color dodge brightens snow far more than dark forest, and black leaves the painting as it is.
    function drawFlash(lights, box) {
        flash.canvas.hidden = !lights.length;
        if (!lights.length) return;
        const { width, height } = flash.canvas;
        flash.globalCompositeOperation = 'source-over';
        flash.globalAlpha = 1;
        flash.fillStyle = '#000';
        flash.fillRect(0, 0, width, height);
        flash.globalCompositeOperation = 'lighter';
        const reach = .8 * Math.max(box.width, box.height);
        for (const { x, y, tint, power } of lights) {
            flash.save();
            flash.translate((x - box.left) / box.width * width, (y - box.top) / box.height * height);
            flash.scale(reach / box.width * width, reach / box.height * height);
            const glow = flash.createRadialGradient(0, 0, 0, 0, 0, 1);
            glow.addColorStop(0, tint.color);
            glow.addColorStop(.5, tint.color + '80');
            glow.addColorStop(1, tint.color + '00');
            flash.globalAlpha = Math.min(.5, power * .5) * (isParty() ? 1 : .45) / Math.sqrt(lights.length);
            flash.fillStyle = glow;
            flash.fillRect(-1, -1, 2, 2);
            flash.restore();
        }
    }

    // The aurora and the lanterns are saved for midnight. Until then the scene stays calm.
    const isParty = () => document.body.dataset.stage === 'party';
    let auroraLevel = 0;
    function drawAurora(time, dt) {
        auroraLevel = Math.max(0, Math.min(1, auroraLevel + (isParty() ? dt : -dt) / 7));
        aurora.canvas.hidden = !auroraLevel;
        if (!auroraLevel) return;
        const { width, height } = aurora.canvas;
        aurora.clearRect(0, 0, width, height);
        aurora.globalCompositeOperation = 'lighter';
        curtains.forEach((ray, i) => {
            for (let x = 0; x < width; x++) {
                const u = x / width * 6.28 + i * 2.1;
                const fold = Math.sin(u * 1.3 + time * .11) + .5 * Math.sin(u * 2.9 - time * .17) + .2 * Math.sin(u * 7 + time * .3);
                const base = height * (.72 - i * .13 + fold * .1);
                const tall = height * (.42 + .14 * Math.sin(u * 2.3 - time * .23));
                const drift = .5 + .5 * Math.sin(u * .9 - time * .13 + i);
                const rays = .72 + .28 * Math.sin(u * 19 + 4 * fold + time * .5);
                aurora.globalAlpha = drift * rays * .5 * auroraLevel;
                aurora.drawImage(ray, x, base - tall, 1, tall);
            }
        });
    }

    // Lanterns rise from the lake, shrinking as they drift away. A crowd of them goes first.
    const lanterns = [];
    let nextLantern = 0;
    let crowdUntil = 0;
    function drawLanterns(time, box) {
        if (!isParty()) crowdUntil = 0;
        else crowdUntil ||= time + 25;
        if (isParty() && time > nextLantern) {
            nextLantern = time + (time < crowdUntil ? .45 : 6) * (.7 + Math.random() * .6);
            // They fan out to both sides, leaving the greeting easy to read.
            const side = Math.random() < .5 ? -1 : 1;
            lanterns.push({
                start: time, from: .5 + side * Math.random() * .17, drift: side * (.2 + Math.random() * .25),
                phase: Math.random() * 6.28, scale: .7 + Math.random() * .6,
            });
        }
        const waterline = box.top + box.height * (top + 14) / art.naturalHeight;
        for (let i = lanterns.length - 1; i >= 0; i--) {
            const lantern = lanterns[i];
            const t = (time - lantern.start) / 48;
            if (t >= 1) {
                lanterns.splice(i, 1);
                continue;
            }
            const size = lantern.size = Math.min(30, 14 + innerWidth * .012) * lantern.scale * (1 - .6 * t);
            const x = lantern.x = box.left + box.width * (lantern.from + lantern.drift * t ** .6) + 9 * Math.sin(time * .5 + lantern.phase);
            const y = waterline - (waterline + 40) * t ** .85;
            const fade = lantern.fade = Math.min(1, t * 18, (1 - t) * 5);
            const flicker = .85 + .15 * Math.sin(time * 9 + lantern.phase * 5);
            air.globalAlpha = fade * .55 * flicker;
            air.drawImage(warmth, x - size * 1.9, y - size * 1.7, size * 3.8, size * 3.8);
            air.globalAlpha = fade * flicker;
            air.save();
            air.translate(x, y);
            air.rotate(.09 * Math.sin(time * .8 + lantern.phase));
            air.drawImage(paperLantern, -size / 2, -size * .6, size, size * 1.2);
            air.restore();
        }
    }

    function drawBoat(time, box) {
        if (!boat.naturalWidth) return;
        const [line, length] = water.boat;
        const scale = box.width / art.naturalWidth;
        const width = length * scale;
        const height = width * boat.naturalHeight / boat.naturalWidth;
        // The boat eases to a stop and turns around at each end of its route.
        const x = box.left + box.width * (.5 + .13 * Math.sin(time * .045));
        const turn = Math.max(-1, Math.min(1, Math.cos(time * .045) * 9));
        const y = box.top + line / art.naturalHeight * box.height + Math.sin(time * 1.1) * height * .012;
        air.save();
        air.translate(x, y);
        air.rotate(.018 * Math.sin(time * .9));
        air.scale(turn, 1);
        air.globalAlpha = 1;
        air.drawImage(boat, -width / 2, -height, width, height);
        // Lamplight spills from the cabin.
        air.globalAlpha = .38 + .04 * Math.sin(time * 5);
        air.drawImage(warmth, -width * .42, -height * 1.05, width * .75, height * 1.1);
        // A squat mirror image, cut into slices that sway on their own.
        const slices = 14;
        const slice = boat.naturalHeight / slices;
        for (let i = 0; i < slices; i++) {
            air.globalAlpha = .5 * (1 - i / slices);
            const sway = (.3 + i * .18) * Math.sin(i * .9 - time * 2.4);
            air.drawImage(boat, 0, (slices - 1 - i) * slice, boat.naturalWidth, slice,
                sway - width / 2, i * height * .6 / slices, width, height * .6 / slices + .5);
        }
        air.restore();
    }

    function drawSmoke(time, box) {
        const unit = box.height / art.naturalHeight;
        water.chimneys.forEach(([cx, cy], chimney) => {
            for (let i = 0; i < 9; i++) {
                const t = (time * .075 + i / 9 + chimney * .37) % 1;
                const size = (9 + 46 * t) * unit;
                const x = box.left + cx / art.naturalWidth * box.width + (34 * t * t + 7 * Math.sin(t * 7 + time * .4 + chimney) * t) * unit;
                air.globalAlpha = .7 * Math.min(1, t * 8) * (1 - t);
                air.drawImage(puff, x - size / 2, box.top + (cy - 95 * t) * unit - size / 2, size, size);
            }
        });
    }

    const flakes = Array.from({ length: 150 }, (_, i) => ({
        x: Math.random(), y: Math.random(), phase: Math.random() * 6.28, layer: i % 3,
    }));
    function drawSnow(time) {
        air.fillStyle = '#e4efff';
        const count = Math.min(flakes.length, innerWidth * innerHeight / 7000);
        for (let layer = 0; layer < 3; layer++) {
            const radius = .8 + layer * .65;
            air.globalAlpha = .4 + layer * .13;
            air.beginPath();
            for (let i = layer; i < count; i += 3) {
                const { x, y, phase } = flakes[i];
                const px = (x * innerWidth + time * (4 + layer * 5) + 14 * Math.sin(time * .6 + phase)) % (innerWidth + 20) - 10;
                const py = (y * innerHeight + time * (16 + layer * 15)) % (innerHeight + 20) - 10;
                air.moveTo(px + radius, py);
                air.arc(px, py, radius, 0, 6.29);
            }
            air.fill();
        }
    }

    function drawAir(time, box) {
        const { canvas } = air;
        const scale = Math.min(devicePixelRatio, 2, Math.sqrt(3000000 / (innerWidth * innerHeight)));
        const width = Math.round(innerWidth * scale);
        const height = Math.round(innerHeight * scale);
        if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
        }
        air.setTransform(scale, 0, 0, scale, 0, 0);
        air.clearRect(0, 0, innerWidth, innerHeight);
        air.imageSmoothingQuality = 'high';
        if (ready) {
            drawSmoke(time, box);
            drawBoat(time, box);
            drawLanterns(time, box);
        }
        drawSnow(time);
    }

    let frame;
    let last = 0;
    let pace = .016;
    let leanUntil = 0;
    let count = 0;
    function draw(now) {
        frame = requestAnimationFrame(draw);
        if (now - last < 15) return; // Fast displays gain nothing above about 60 frames a second here.
        const dt = Math.min(.1, (now - last) / 1000);
        last = now;
        const lights = window.fireworks.lights();
        const box = landscape.getBoundingClientRect();
        drawAir(now / 1000, box);
        drawFlash(lights, box);
        // Slow devices refresh the water and the aurora less often, which keeps the fireworks smooth.
        pace += (dt - pace) * .1;
        if (pace > .026) leanUntil = now + 10000;
        const every = now < leanUntil ? 4 : 1;
        if (++count % every) return;
        drawAurora(now / 1000, dt * every);
        if (ready) drawLake(now / 1000, lights, box);
    }
    function play() {
        cancelAnimationFrame(frame);
        for (const { canvas } of [aurora, lake, flash, air]) canvas.hidden = reduced.matches;
        if (!reduced.matches) frame = requestAnimationFrame(draw);
    }

    art.addEventListener('load', fill);
    if (art.complete) fill();
    reduced.addEventListener('change', play);
    play();
})();
