// تالار قلعه: دیوار سنگی، شومینه، پنجرهٔ قوسی، مشعل، پرچم و فرش
export function buildHall(T, scene, renderer) {
    const phone = matchMedia('(pointer: coarse)').matches
    const rand = (a, b) => a + Math.random() * (b - a)
    const std = (o) => new T.MeshStandardMaterial({ roughness: .9, ...o })
    const add = (geo, m, x = 0, y = 0, z = 0, parent = scene) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o }
    const canvas = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t }
    // بافت سنگ‌چین با لبه، لکه و ترک
    const masonry = (cols, rows, base) => canvas(1024, 1024, g => {
        const w = 1024 / cols, h = 1024 / rows
        g.fillStyle = '#15120f'; g.fillRect(0, 0, 1024, 1024)
        for (let r = 0; r < rows; r++) for (let c = -1; c < cols; c++) {
            const x = c * w + (r % 2) * w / 2, y = r * h, l = base + rand(-9, 9)
            for (const [d, k] of [[4, -14], [7, 8], [11, 0]]) { g.fillStyle = `hsl(32,9%,${l + k}%)`; g.beginPath(); g.roundRect(x + d, y + d, w - d * 2, h - d * 2, 10); g.fill() }
        }
        for (let i = 0; i < 26000; i++) { g.fillStyle = Math.random() < .5 ? '#0003' : '#fff1'; const s = rand(1, 5); g.fillRect(rand(0, 1024), rand(0, 1024), s, s) }
        g.strokeStyle = '#0006'
        for (let i = 0; i < 40; i++) { let x = rand(0, 1024), y = rand(0, 1024); g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 5; k++) g.lineTo(x += rand(-18, 18), y += rand(2, 20)); g.stroke() }
    })
    const stone = (map, rx, ry, rough = .92) => { const t = map.clone(); t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(rx, ry); return std({ map: t, bumpMap: phone ? null : t, bumpScale: 4, roughness: rough }) }
    const bricks = masonry(5, 9, 34), flags = masonry(4, 4, 27)

    const env = new T.Scene()
    for (const [color, p, x, y, z] of [[0x8aa4d0, 3, 0, 3, -5], [0xffffff, 2, 0, 5, 3], [0xff8a35, 3, -4, 1, 2], [0xff8a35, 2, 5, 2, 1]])
        add(new T.PlaneGeometry(4, 3), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(p), side: T.DoubleSide }), x, y, z, env).lookAt(0, 1, 0)
    const pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, .04).texture; pm.dispose()
    scene.background = new T.Color(0x07060a); scene.fog = new T.Fog(0x07060a, 18, 40)

    const sun = new T.DirectionalLight(0xffe6c8, 1.7); sun.position.set(-3, 7, 5); sun.castShadow = true
    sun.shadow.mapSize.set(2048, 2048); sun.shadow.normalBias = .03
    Object.assign(sun.shadow.camera, { left: -6, right: 6, top: 6, bottom: -6 })
    const rim = new T.DirectionalLight(0x7f9fe0, 1.8); rim.position.set(3, 4, -4)
    scene.add(sun, rim, new T.HemisphereLight(0xaab4d0, 0x2a1c12, .8))

    // کف، فرش و دیوارها (دیوارها فقط از داخل دیده می‌شوند)
    add(new T.PlaneGeometry(16, 24), stone(flags, 4, 6, .6), 0, 0, 5).rotation.x = -Math.PI / 2
    const carpet = canvas(256, 1024, g => {
        g.fillStyle = '#4d0b12'; g.fillRect(0, 0, 256, 1024)
        for (let i = 0; i < 9000; i++) { g.fillStyle = Math.random() < .5 ? '#0002' : '#ff667712'; g.fillRect(rand(0, 256), rand(0, 1024), 3, 3) }
        g.strokeStyle = '#b08a45'; for (const [x, w] of [[12, 8], [30, 3]]) { g.lineWidth = w; g.strokeRect(x, x, 256 - x * 2, 1024 - x * 2) }
    })
    add(new T.PlaneGeometry(2.7, 13), std({ map: carpet }), 0, .012, 1).rotation.x = -Math.PI / 2
    add(new T.PlaneGeometry(16, 11), stone(bricks, 4, 3), 0, 5.5, -5.5)
    for (const s of [-1, 1]) add(new T.PlaneGeometry(24, 11), stone(bricks, 6, 3), s * 8, 5.5, 5).rotation.y = -s * Math.PI / 2

    const rock = stone(bricks, 1, 3), trim = std({ color: 0x6a6158, roughness: .8 })
    for (const x of [-6, -3.15, 3.15, 6]) {
        add(new T.CylinderGeometry(.3, .34, 7.4, 16), rock, x, 3.7, -5.3)
        for (const [y, r] of [[.2, .5], [.5, .4], [5.3, .42], [7.5, .48]]) add(new T.CylinderGeometry(r, r, .24, 16), trim, x, y, -5.3)
    }
    const arch = (w, h) => { const s = new T.Shape(); s.moveTo(-w, 0); s.lineTo(-w, h); s.quadraticCurveTo(-w, h + w, 0, h + w * 1.5); s.quadraticCurveTo(w, h + w, w, h); s.lineTo(w, 0); return new T.ShapeGeometry(s, 24) }
    // پنجره‌های شیشه‌رنگی
    const glass = canvas(128, 256, g => {
        for (let y = 0; y < 256; y += 16) for (let x = 0; x < 128; x += 16) { g.fillStyle = `hsl(${rand(200, 250)},55%,${rand(22, 55)}%)`; g.fillRect(x, y, 15, 15) }
        g.fillStyle = '#0b0a0c'; g.fillRect(61, 0, 6, 256); for (const y of [80, 160]) g.fillRect(0, y, 128, 5)
    })
    glass.repeat.set(1 / 1.1, 1 / 3); glass.offset.set(.5, 0)
    for (const x of [-2.15, 2.15, -4.6, 4.6]) {
        add(arch(.68, 2.1), trim, x, 1.55, -5.47)
        add(arch(.55, 2.1), new T.MeshBasicMaterial({ map: glass, fog: false }), x, 1.65, -5.45)
    }
    // شومینهٔ بزرگ
    add(arch(1.35, 1.3), trim, 0, 0, -5.46)
    add(arch(1.1, 1.2), new T.MeshBasicMaterial({ color: 0x0a0503 }), 0, 0, -5.44)
    add(new T.BoxGeometry(3.2, .22, .6), trim, 0, 3.4, -5.3)
    const wood = std({ color: 0x2b1a0e }), iron = std({ color: 0x1c1b1c, metalness: .8, roughness: .45 })
    for (const r of [-.5, .5, 0]) add(new T.CylinderGeometry(.1, .1, 1.3, 8), wood, r * .3, .15, -5.15).rotation.set(0, r, Math.PI / 2)
    // پرچم‌ها
    const banner = canvas(128, 320, g => {
        g.fillStyle = '#5a0e16'; g.beginPath(); g.moveTo(0, 0); g.lineTo(128, 0); g.lineTo(128, 320); g.lineTo(64, 275); g.lineTo(0, 320); g.fill()
        g.strokeStyle = g.fillStyle = '#c9a052'; g.lineWidth = 6; g.strokeRect(10, 8, 108, 250)
        g.font = '700 64px serif'; g.textAlign = 'center'; g.fillText('Yey', 64, 150)
    })
    for (const x of [-3.15, 3.15]) add(new T.PlaneGeometry(.8, 2), std({ map: banner, transparent: true }), x, 3.9, -4.92)

    // آتش: شومینه و مشعل‌ها
    const glow = canvas(128, 128, g => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64); r.addColorStop(0, '#fff0bf'); r.addColorStop(.3, '#ff8a20bb'); r.addColorStop(1, '#a0200000'); g.fillStyle = r; g.fillRect(0, 0, 128, 128) })
    const flames = [], lights = []
    const fire = (x, y, z, size, n, power) => {
        const count = phone ? Math.ceil(n / 2) : n
        for (let i = 0; i < count; i++) {
            const s = new T.Sprite(new T.SpriteMaterial({ map: glow, blending: T.AdditiveBlending, depthWrite: false })); scene.add(s)
            flames.push({ s, x, y, z, size, o: i / count, dx: rand(-1, 1) })
        }
        if (power && (!phone || size > 1)) { const l = new T.PointLight(0xff8a30, power, 10, 1.6); l.position.set(x, y + .2, z + .5); scene.add(l); lights.push({ l, power }) }
    }
    fire(0, .3, -5.1, 1.1, 18, 22)
    for (const x of [-6, -3.15, 3.15, 6]) {
        add(new T.CylinderGeometry(.06, .03, .6, 8), wood, x, 2.3, -4.85).rotation.x = .25
        add(new T.CylinderGeometry(.11, .07, .14, 10), iron, x, 2.6, -4.78)
        fire(x, 2.72, -4.76, .34, 6, Math.abs(x) < 4 ? 9 : 0)
    }
    const move = t => {
        flames.forEach(f => {
            const k = (t * .9 + f.o) % 1, s = f.size * (1 - k * .8)
            f.s.position.set(f.x + f.dx * f.size * .3 * (1 - k), f.y + k * f.size * 1.1, f.z)
            f.s.scale.set(s, s * 1.4, 1); f.s.material.opacity = (1 - k) * .85
        })
        lights.forEach(({ l, power }, i) => l.intensity = power * (1 + Math.sin(t * 9 + i) * .1 + Math.sin(t * 23 + i * 2) * .06))
    }
    move(1)
    return move
}
