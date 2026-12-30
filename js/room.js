// ایستگاه فضایی: عرشهٔ دید با پنجرهٔ پانورامیک، زمین و تجهیزات
export function buildRoom(T, Rounded, scene, renderer) {
    const std = (color, metalness = .8, roughness = .4, extra = {}) => new T.MeshStandardMaterial({ color, metalness, roughness, ...extra })
    const glow = (color, p = 2.5) => std(0, 0, 1, { emissive: color, emissiveIntensity: p })
    const add = (geo, m, x = 0, y = 0, z = 0, parent = scene) => { const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; parent.add(o); return o }
    const box = (w, h, d, r = .03) => new Rounded(w, h, d, 2, Math.min(r, w / 2.1, h / 2.1, d / 2.1))
    const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return [c.getContext('2d'), t] }
    // HDR محیط از پنل‌های نورانی
    const env = new T.Scene()
    for (const [color, p, x, y, z] of [[0x6fa8ff, 6, 0, 1, -5], [0xffffff, 3, 0, 5, 1], [0xff9a55, 2, -5, 1, 1], [0x55ddff, 2, 5, 1, 1]]) {
        const m = add(new T.PlaneGeometry(4, 2), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(p), side: T.DoubleSide }), x, y, z, env); m.lookAt(0, 1, 0)
    }
    const pm = new T.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, .03).texture; pm.dispose()
    scene.background = new T.Color(0x02030a)
    const key = new T.DirectionalLight(0xdfeaff, 2); key.position.set(-3, 5, 4); key.castShadow = true
    key.shadow.mapSize.set(2048, 2048); key.shadow.normalBias = .02; key.shadow.radius = 4
    Object.assign(key.shadow.camera, { left: -4, right: 4, top: 4, bottom: -4 })
    const rim = new T.DirectionalLight(0x5f9dff, 2.6); rim.position.set(2, 3, -5)
    const fill = new T.DirectionalLight(0xffdcc0, .9); fill.position.set(1, 2, 5)
    scene.add(key, rim, fill)

    const hull = std(0x7b8492, .85, .38), dark = std(0x1a1e27, .8, .45), cyan = glow(0x39d5ff), amber = glow(0xff8a2a), red = glow(0xff2030)
    // کف: صفحه‌های فلزی و خطوط نور
    add(new T.CircleGeometry(5.6, 48), std(0x0e1117, .5, .6)).rotation.x = -Math.PI / 2
    for (let x = -4; x <= 4; x++) for (let z = -4; z <= 4; z++) if (x * x + z * z < 24) add(box(.96, .02, .96, .01), std((x + z) % 2 ? 0x191d26 : 0x151922, .5, .62), x, 0, z)
    for (const [r, m] of [[1.9, cyan], [4.6, amber]]) add(new T.TorusGeometry(r, .012, 6, 96), m, 0, .025, -.3).rotation.x = Math.PI / 2
    // پنجرهٔ منحنی و قاب‌ها
    for (let i = -5; i <= 5; i++) {
        const a = i * .2, x = Math.sin(a) * 6, z = 1 - Math.cos(a) * 6
        const rib = add(box(.12, 3.9, .24), hull, x, 1.95, z); rib.rotation.y = -a
        add(box(.025, 3, .02), cyan, x * .975, 1.9, z + .14).rotation.y = -a
        const beam = add(box(.14, .16, 3.4), dark, x * .76, 3.85, z * .5 + .4); beam.rotation.y = -a
    }
    for (const [y, h, r] of [[.25, .5, 6], [3.82, .25, 6]]) {
        add(new T.CylinderGeometry(r, r, h, 64, 1, true, Math.PI - 1.08, 2.16), std(0x2a303c, .85, .4, { side: T.DoubleSide }), 0, y, 1)
    }
    // کنسول‌ها با نمایشگر زنده
    const screens = []
    for (const [x, z, ry] of [[-2.5, -2.4, .6], [2.5, -2.4, -.6], [-3.5, -.4, 1.2], [3.5, -.4, -1.2]]) {
        const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = ry; scene.add(g)
        add(box(1.1, .85, .45, .08), dark, 0, .42, 0, g); add(box(1.2, .07, .6), hull, 0, .88, .03, g)
        const [ctx, tex] = canvas(256, 128); screens.push({ ctx, tex })
        add(new T.PlaneGeometry(.9, .45), new T.MeshBasicMaterial({ map: tex }), 0, 1.22, -.12, g).rotation.x = -.2
        for (let k = 0; k < 8; k++) add(box(.07, .025, .05), [cyan, amber, red][k % 3], -.4 + k * .11, .93, .18, g)
        add(box(.34, .34, .06), hull, 0, .45, .24, g)
    }
    const alarms = [-1, 1].map(s => add(new T.SphereGeometry(.07, 16, 12), red.clone(), s * 4.2, 3.4, -2.6))
    // زمین، ابر، جو، ستاره و سحابی
    const load = new T.TextureLoader(), tex = n => { const t = load.load(`assets/3d/space/${n}`); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; return t }
    const earth = new T.Group(); earth.position.set(5, -15, -46); earth.rotation.z = .35; scene.add(earth)
    const globe = add(new T.SphereGeometry(19, 96, 64), new T.MeshStandardMaterial({ map: tex('earth_atmos_2048.jpg'), emissiveMap: tex('earth_lights_2048.png'), emissive: 0xffc070, emissiveIntensity: .9, roughness: 1 }), 0, 0, 0, earth)
    const clouds = add(new T.SphereGeometry(19.15, 96, 64), new T.MeshStandardMaterial({ map: tex('earth_clouds_1024.png'), transparent: true, depthWrite: false, opacity: .85 }), 0, 0, 0, earth)
    globe.castShadow = clouds.castShadow = globe.receiveShadow = clouds.receiveShadow = false
    add(new T.SphereGeometry(19.7, 64, 48), new T.ShaderMaterial({ transparent: true, side: T.BackSide, blending: T.AdditiveBlending, depthWrite: false,
        vertexShader: 'varying vec3 n,v;void main(){vec4 p=modelViewMatrix*vec4(position,1.);n=normalMatrix*normal;v=p.xyz;gl_Position=projectionMatrix*p;}',
        fragmentShader: 'varying vec3 n,v;void main(){float f=pow(clamp(dot(normalize(n),normalize(v))*3.2,0.,1.),2.);gl_FragColor=vec4(.25,.55,1.,f);}' }), 0, 0, 0, earth)
    const pts = []
    for (let i = 0; i < 2500; i++) { const v = new T.Vector3().randomDirection().multiplyScalar(80); pts.push(v.x, v.y, -Math.abs(v.z)) }
    const stars = new T.Points(new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(pts, 3)), new T.PointsMaterial({ color: 0xdde8ff, size: 1.6, sizeAttenuation: false }))
    scene.add(stars)
    const [n, neb] = canvas(256, 256)
    for (let i = 0; i < 60; i++) { const x = 70 + Math.random() * 116, y = 70 + Math.random() * 116, g = n.createRadialGradient(x, y, 0, x, y, 30 + Math.random() * 40); g.addColorStop(0, `hsla(${210 + Math.random() * 110},70%,50%,.09)`); g.addColorStop(1, 'transparent'); n.fillStyle = g; n.fillRect(0, 0, 256, 256) }
    const cloud = new T.Sprite(new T.SpriteMaterial({ map: neb, blending: T.AdditiveBlending, depthWrite: false })); cloud.position.set(-22, 14, -60); cloud.scale.set(55, 40, 1); scene.add(cloud)
    // ستون‌های نور حجمی
    for (const x of [-1.6, 1.6]) add(new T.CylinderGeometry(.12, .8, 3.8, 24, 1, true), new T.MeshBasicMaterial({ color: 0x4aa8ff, transparent: true, opacity: .035, blending: T.AdditiveBlending, depthWrite: false, side: T.DoubleSide }), x, 1.9, -1).castShadow = false

    let drawn = 0
    return t => {
        globe.rotation.y = 3.6 + t * .006; clouds.rotation.y = t * .009
        alarms.forEach((a, i) => a.material.emissiveIntensity = Math.sin(t * 2 + i * 3) > .6 ? 5 : .3)
        if (t - drawn < .2) return
        drawn = t
        screens.forEach(({ ctx: g, tex }, k) => {
            g.fillStyle = '#04141f'; g.fillRect(0, 0, 256, 128); g.strokeStyle = g.fillStyle = k % 2 ? '#ffae52' : '#4fe0ff'; g.lineWidth = 2; g.beginPath()
            for (let x = 0; x < 256; x += 6) g.lineTo(x, 40 + Math.sin(x * .06 + t * 2 + k) * 18 * Math.sin(x * .013 + t))
            g.stroke()
            for (let i = 0; i < 14; i++) g.fillRect(10 + i * 17, 118, 11, -8 - Math.abs(Math.sin(t + i * 1.7 + k)) * 40)
            tex.needsUpdate = true
        })
    }
}
