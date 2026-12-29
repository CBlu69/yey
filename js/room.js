// دکور اتاق لابی
export function buildRoom(T, RoundedBox, scene) {
    const mat = (color, rough = .7, extra = {}) => new T.MeshStandardMaterial({ color, roughness: rough, ...extra })
    const neon = color => mat(color, .4, { emissive: color, emissiveIntensity: 1.4 })
    const add = (geo, m, x, y, z) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; scene.add(o); return o }
    const box = (w, h, d, r = .08) => new RoundedBox(w, h, d, 3, Math.min(r, w / 2.1, h / 2.1, d / 2.1))
    const cyl = (a, b, h) => new T.CylinderGeometry(a, b, h, 32)
    const ball = r => new T.SphereGeometry(r, 24, 18)
    const paint = (w, h, draw) => {
        const c = document.createElement('canvas'); c.width = w; c.height = h
        draw(c.getContext('2d'))
        const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4
        return t
    }
    // کف چوبی و دیوارها
    const wood = paint(512, 512, g => {
        for (let i = 0; i < 16; i++) for (let j = -1; j < 4; j++) {
            g.fillStyle = `hsl(${22 + Math.random() * 8} 42% ${30 + Math.random() * 12}%)`
            g.fillRect(i * 32, j * 170 + (i % 3) * 57, 31, 168)
        }
    })
    add(box(10, .3, 10), mat(0xffffff, .45, { map: wood }), 0, -.15, 0)
    add(box(10, 4.4, .2), mat(0x3b3470), 0, 2.2, -5)
    add(box(.2, 4.4, 10), mat(0x453a7e), -5, 2.2, 0)
    add(box(10, .18, .1), mat(0xf1ece2), 0, .09, -4.86)
    add(box(.1, .18, 10), mat(0xf1ece2), -4.86, .09, 0)
    // پنجرهٔ شب با شهر و ماه
    const night = paint(512, 384, g => {
        const sky = g.createLinearGradient(0, 0, 0, 384); sky.addColorStop(0, '#0b1140'); sky.addColorStop(1, '#8a5bb8')
        g.fillStyle = sky; g.fillRect(0, 0, 512, 384)
        g.fillStyle = '#fff'; for (let i = 0; i < 90; i++) g.fillRect(Math.random() * 512, Math.random() * 220, 2, 2)
        g.beginPath(); g.arc(400, 80, 34, 0, 7); g.fill()
        for (let x = 0; x < 512; x += 56) {
            const h = 80 + Math.random() * 140; g.fillStyle = '#12102a'; g.fillRect(x, 384 - h, 50, h)
            g.fillStyle = '#ffd97a'; for (let y = 394 - h; y < 370; y += 22) for (let k = 8; k < 44; k += 16) if (Math.random() > .5) g.fillRect(x + k, y, 8, 10)
        }
    })
    add(box(2.6, 2, .1), mat(0xf1ece2), -2.4, 2.5, -4.87)
    add(new T.PlaneGeometry(2.4, 1.8), new T.MeshBasicMaterial({ map: night }), -2.4, 2.5, -4.8)
    add(box(.07, 1.8, .05), mat(0xf1ece2), -2.4, 2.5, -4.78)
    for (const x of [-3.95, -.85]) add(box(.5, 2.5, .18), mat(0xc0487a, .95), x, 2.4, -4.75)
    // مبل با کوسن
    const sofa = mat(0x17988a, .95)
    add(box(3.4, .45, 1.2, .18), sofa, 1.6, .38, -4.2); add(box(3.4, 1.1, .4, .18), sofa, 1.6, .9, -4.65)
    for (const x of [-.2, 3.4]) add(box(.4, .85, 1.25, .18), sofa, x, .55, -4.2)
    ;[0xffc14d, 0xff6f91, 0x8e7dff].forEach((c, i) => add(box(.6, .55, .22, .11), mat(c, .9), .6 + i, .85, -4.35).rotation.z = (i - 1) * .18)
    // فرش و میز با لیوان‌ها
    ;[[2.6, 0x6d4fd8], [2.1, 0xf1ece2], [1.9, 0x8566e8]].forEach(([r, c], i) => add(cyl(r, r, .02), mat(c, 1), 0, .015 + i * .006, 0))
    add(cyl(.8, .8, .1), mat(0x8a5636, .35), 1.5, .5, -2.7); add(cyl(.12, .3, .45), mat(0x2a2438), 1.5, .23, -2.7)
    ;[[1.2, 0xff5c6c], [1.75, 0x4dc3ff]].forEach(([x, c]) => add(cyl(.11, .09, .22), mat(c, .3), x, .66, -2.65))
    add(box(.6, .07, .6, .02), mat(0xf6b93b), 1.5, .59, -2.95)
    // تلویزیون و میزش روی دیوار چپ
    add(box(.8, .6, 2.8), mat(0x2b2440, .5), -4.45, .3, -.6)
    add(box(.12, 1.5, 2.5), mat(0x0c0c12, .3), -4.75, 1.65, -.6)
    const screen = paint(256, 160, g => {
        const s = g.createLinearGradient(0, 0, 256, 160); s.addColorStop(0, '#ff5fa2'); s.addColorStop(1, '#4f7cff'); g.fillStyle = s; g.fillRect(0, 0, 256, 160)
        g.fillStyle = '#fff'; g.font = '900 64px sans-serif'; g.textAlign = 'center'; g.fillText('Yey', 128, 102)
    })
    add(new T.PlaneGeometry(2.3, 1.32), new T.MeshBasicMaterial({ map: screen }), -4.68, 1.65, -.6).rotation.y = Math.PI / 2
    // کتابخانه
    add(box(.5, 2.6, 1.4), mat(0x6e4329, .6), -4.65, 1.3, -3.3)
    for (let s = 0; s < 3; s++) for (let i = 0; i < 7; i++) add(box(.12, .42 + Math.random() * .2, .13, .02), mat(new T.Color().setHSL(Math.random(), .65, .55)), -4.36, .7 + s * .75, -3.85 + i * .18)
    // گلدان با برگ
    add(cyl(.34, .24, .55), mat(0xd9774f), 4.3, .28, -4.3)
    for (let i = 0; i < 26; i++) add(ball(.2), mat(i % 2 ? 0x2fa35c : 0x45c172, .9), 4.3 + (Math.random() - .5) * .8, .8 + Math.random() * 1.1, -4.3 + (Math.random() - .5) * .7).scale.set(1, .55, 1)
    // پاف‌ها
    ;[[3.5, -1, 0xff7a59], [-3.2, -2.2, 0x4d7dff]].forEach(([x, z, c]) => add(ball(.55), mat(c, 1), x, .3, z).scale.set(1, .6, 1))
    // آباژور
    add(cyl(.04, .04, 2), mat(0xd6b25e, .3), 4.4, 1, -2.9); add(cyl(.2, .42, .5), neon(0xffc97a), 4.4, 2.2, -2.9)
    const lamp = new T.PointLight(0xffb45c, 14, 8); lamp.position.set(4.1, 2, -2.7); scene.add(lamp)
    const tv = new T.PointLight(0xa86bff, 8, 6); tv.position.set(-4, 1.7, -.6); scene.add(tv)
    // ریسه و قاب‌ها
    const colors = [0xffd166, 0xff5fa2, 0x5ee0ff, 0x8dff9a]
    for (let i = 0; i < 28; i++) add(ball(.06), neon(colors[i % 4]), -4.7 + i * .35, 4 - Math.abs(Math.sin(i * .5)) * .3, -4.82).castShadow = false
    ;[[1, 0xff8a65], [2.2, 0x64d8cb], [3.4, 0xffd54f]].forEach(([x, c], i) => { add(box(.9, 1.1, .08, .02), mat(0xf1ece2), x, 2.6 - (i % 2) * .2, -4.86); add(box(.72, .92, .04, .02), mat(c), x, 2.6 - (i % 2) * .2, -4.81) })
}
