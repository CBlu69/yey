import { USERS_DATABASE } from './config.js'
import { getCurrentUser } from './auth.js'
import { isOnline } from './presence.js'
import { OPTIONS, clean, looks, loadLooks, saveLook } from './looks.js'

const pane = document.getElementById('tab-lobby'), flat = document.getElementById('lobby-room')
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

async function start() {
    const T = await import('./vendor/three.module.min.js')
    const { RoundedBoxGeometry } = await import('./vendor/RoundedBoxGeometry.js')
    const { buildRoom } = await import('./room.js')
    const renderer = new T.WebGLRenderer({ antialias: true, alpha: true })
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    renderer.shadowMap.enabled = true
    renderer.shadowMap.type = T.PCFSoftShadowMap
    renderer.outputColorSpace = T.SRGBColorSpace
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1.25
    const canvas = renderer.domElement
    canvas.id = 'lobby-3d'
    flat.before(canvas)
    pane.classList.add('has-3d')

    const scene = new T.Scene(), camera = new T.PerspectiveCamera(42, 1, .1, 100)
    scene.add(new T.HemisphereLight(0xcfd6ff, 0x1a1030, 1.6))
    const sun = new T.DirectionalLight(0xffffff, 2)
    sun.position.set(4, 9, 5); sun.castShadow = true
    sun.shadow.mapSize.set(1024, 1024)
    Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 })
    scene.add(sun)

    const mat = (color, rough = .65) => new T.MeshStandardMaterial({ color, roughness: rough })
    const add = (parent, geo, material, x = 0, y = 0, z = 0) => {
        const m = new T.Mesh(geo, material)
        m.position.set(x, y, z); m.castShadow = m.receiveShadow = true
        parent.add(m); return m
    }
    const box = (w, h, d) => new T.BoxGeometry(w, h, d)
    const ball = r => new T.SphereGeometry(r, 24, 18)
    const pill = (r, l) => new T.CapsuleGeometry(r, l, 6, 14)

    buildRoom(T, RoundedBoxGeometry, scene)

    function label(text, color) {
        const c = document.createElement('canvas'); c.width = 320; c.height = 80
        const g = c.getContext('2d')
        g.fillStyle = 'rgba(8,8,16,.82)'; g.beginPath(); g.roundRect?.(8, 8, 304, 64, 32); g.fill()
        g.font = '700 34px Vazirmatn, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
        g.fillStyle = color; g.fillText(text, 160, 42)
        const texture = new T.CanvasTexture(c); texture.colorSpace = T.SRGBColorSpace
        const s = new T.Sprite(new T.SpriteMaterial({ map: texture, depthTest: false }))
        s.scale.set(1.5, .375, 1); return s
    }

    const loader = new T.TextureLoader(), faces = new Map()
    const face = url => faces.get(url) || faces.set(url, Object.assign(loader.load(url), { colorSpace: T.SRGBColorSpace })).get(url)
    // ساخت (یا بازسازی) بدن کرکتر بر اساس ظاهر انتخاب‌شده
    function dress(u, body, look) {
        body.traverse(o => { o.geometry?.dispose(); o.material?.dispose() })
        body.clear()
        const soft = c => new T.MeshPhysicalMaterial({ color: c, roughness: .55, clearcoat: .35 })
        const color = k => soft(OPTIONS[k][1][look[k]])
        const skin = color('skin'), shirt = color('shirt'), pants = color('pants'), hair = color('hair')
        const white = soft(0xffffff), black = soft(0x14121a), gold = soft(0xffc933), dress = look.outfit === 1
        const limb = (x, y, len, r, material, tip, size) => {
            const pivot = new T.Group(); pivot.position.set(x, y, 0); body.add(pivot)
            add(pivot, pill(r, len), material, 0, -len / 2 - r / 2, 0)
            add(pivot, ball(size), tip, 0, -len - r, tip === skin ? 0 : .05).scale.z = tip === skin ? 1 : 1.5
            return pivot
        }
        const legs = [-.14, .14].map(x => limb(x, .66, .42, .105, dress ? skin : pants, dress ? shirt : white, .13))
        add(body, pill(.25, .3), shirt, 0, 1, 0)
        if (dress) add(body, new T.CylinderGeometry(.22, .46, .46, 32), shirt, 0, .8, 0)
        else add(body, new T.CylinderGeometry(.27, .26, .16, 32), pants, 0, .72, 0)
        add(body, new T.TorusGeometry(.14, .04, 12, 32), white, 0, 1.38, 0).rotation.x = Math.PI / 2
        const arms = [-.34, .34].map(x => limb(x, 1.24, .36, .08, shirt, skin, .1))
        add(body, ball(.42), skin, 0, 1.8, 0)
        const eyes = [-.15, .15].map(x => {
            const eye = add(body, ball(.065), black, x, 1.8, .385)
            add(eye, ball(.022), white, .022, .025, .052)
            add(body, ball(.06), soft(0xff8f8f), x * 1.6, 1.69, .345).scale.set(1, .55, .4)
            add(body, ball(.085), skin, x * 2.75, 1.78, 0)
            if (look.glasses) add(body, new T.TorusGeometry(.105, .018, 8, 28), black, x, 1.8, .45)
            if (look.glasses === 2) add(body, new T.CircleGeometry(.1, 28), black, x, 1.8, .455)
            return eye
        })
        if (look.glasses) add(body, box(.1, .02, .02), black, 0, 1.82, .45)
        add(body, new T.TorusGeometry(.075, .016, 8, 20, Math.PI), black, 0, 1.67, .392).rotation.z = Math.PI
        const style = look.hairStyle
        if (style !== 4) add(body, new T.SphereGeometry(.45, 32, 20, 0, Math.PI * 2, 0, Math.PI * .4), hair, 0, 1.82, -.02).rotation.x = -.22
        if (style === 1) {
            add(body, pill(.3, .42), hair, 0, 1.62, -.24)
            for (const x of [-.38, .38]) add(body, pill(.09, .38), hair, x, 1.66, -.03)
        }
        if (style === 0) for (let k = -2; k <= 2; k++) add(body, ball(.13), hair, k * .11, 2.17 - Math.abs(k) * .035, .17)
        if (style === 2) for (let k = -2; k <= 2; k++) add(body, new T.ConeGeometry(.1, .3, 12), hair, k * .14, 2.3 - Math.abs(k) * .06, 0).rotation.z = -k * .3
        if (style === 3) add(body, ball(.2), hair, 0, 2.27, -.2)
        if (look.hat === 1) {
            add(body, new T.SphereGeometry(.47, 32, 16, 0, Math.PI * 2, 0, Math.PI * .34), shirt, 0, 1.86, 0)
            add(body, box(.4, .04, .28), shirt, 0, 2.08, .45)
        }
        if (look.hat === 2) {
            add(body, new T.CylinderGeometry(.25, .22, .12, 24), gold, 0, 2.3, 0)
            for (let k = 0; k < 6; k++) add(body, new T.ConeGeometry(.06, .16, 8), gold, Math.sin(k * 1.047) * .21, 2.43, Math.cos(k * 1.047) * .21)
        }
        if (look.hat === 3) {
            add(body, new T.SphereGeometry(.48, 32, 16, 0, Math.PI * 2, 0, Math.PI * .36), shirt, 0, 1.88, 0)
            add(body, ball(.12), white, 0, 2.4, 0)
        }
        if (look.hat === 4) for (const x of [-.1, .1]) add(body, ball(.1), shirt, .22 + x, 2.25, .1).scale.set(1, .7, .6)
        // عکس هر نفر مثل نشان روی لباس
        add(body, new T.CircleGeometry(.13, 32), new T.MeshBasicMaterial({ map: face(u.avatar), transparent: true }), 0, 1.08, .265)
        body.traverse(o => o.userData.id = u.id)
        return { legs, arms, eyes }
    }

    const people = Object.values(USERS_DATABASE).map((u, i) => {
        const root = new T.Group(), body = new T.Group()
        root.add(body); scene.add(root); root.scale.setScalar(1.18)
        const look = clean(u, looks[u.id])
        const a = i / 5 * Math.PI * 2
        root.position.set(Math.sin(a) * 2, 0, Math.cos(a) * 2)
        return { u, root, body, look, ...dress(u, body, look), i, target: root.position.clone(), rest: 0, tag: null, online: null }
    })
    function apply(p, look) {
        if (JSON.stringify(look) === JSON.stringify(p.look)) return
        p.look = look
        Object.assign(p, dress(p.u, p.body, look))
    }
    const refresh = () => loadLooks().then(() => people.forEach(p => apply(p, clean(p.u, looks[p.u.id]))))
    refresh()
    setInterval(() => { if (pane.classList.contains('active') && !document.hidden) refresh() }, 20000)

    // ویرایشگر کرکتر خودم با پیش‌نمایش زنده
    function edit() {
        const me = people.find(p => p.u.id === getCurrentUser().id)
        if (!me || document.querySelector('.look-editor')) return
        let draft = { ...me.look }
        const wrap = document.createElement('div')
        wrap.className = 'ui-pop look-editor'
        wrap.innerHTML = '<div><canvas></canvas><div class="look-rows"></div><div class="look-actions"><button type="button" class="on">ذخیره</button><button type="button">🎲 شانسی</button><button type="button">بستن</button></div></div>'
        document.body.append(wrap)
        const view = new T.WebGLRenderer({ canvas: wrap.querySelector('canvas'), antialias: true, alpha: true })
        view.setPixelRatio(Math.min(devicePixelRatio, 2)); view.outputColorSpace = T.SRGBColorSpace
        view.setSize(240, 220, false)
        const stage = new T.Scene(), eye = new T.PerspectiveCamera(36, 240 / 220, .1, 20), body = new T.Group()
        const lamp = new T.DirectionalLight(0xffffff, 2); lamp.position.set(2, 4, 4)
        stage.add(new T.HemisphereLight(0xffffff, 0x332255, 1.8), lamp, body)
        eye.position.set(0, 1.45, 4.3); eye.lookAt(0, 1.3, 0)
        const rows = wrap.querySelector('.look-rows')
        const paint = () => {
            dress(me.u, body, draft)
            rows.replaceChildren(...Object.entries(OPTIONS).map(([key, [title, list]]) => {
                const row = document.createElement('div')
                row.append(Object.assign(document.createElement('small'), { textContent: title }), ...list.map((v, n) => {
                    const b = document.createElement('button')
                    b.type = 'button'; b.className = draft[key] === n ? 'sel' : ''
                    if (typeof v === 'number') { b.classList.add('dot'); b.style.background = '#' + v.toString(16).padStart(6, '0'); b.ariaLabel = `${title} ${n + 1}` }
                    else b.textContent = v
                    b.onclick = () => { draft[key] = n; const y = rows.scrollTop; paint(); rows.scrollTop = y }
                    return b
                }))
                return row
            }))
        }
        paint()
        view.setAnimationLoop(now => { body.rotation.y = calm ? 0 : Math.sin(now / 900) * .6; view.render(stage, eye) })
        const close = () => {
            view.setAnimationLoop(null)
            body.traverse(o => { o.geometry?.dispose(); o.material?.dispose() })
            view.dispose(); view.forceContextLoss(); wrap.remove()
        }
        const [save, random, cancel] = wrap.querySelectorAll('.look-actions button')
        save.onclick = async () => {
            save.disabled = true
            apply(me, { ...draft })
            const shared = await saveLook(me.u.id, { ...draft })
            close()
            window.showToast?.(shared ? 'کرکترت ذخیره شد ✨' : 'فقط روی همین گوشی ذخیره شد؛ بقیه هنوز نمی‌بینن', shared ? 'success' : 'warning')
        }
        random.onclick = () => {
            for (const [k, [, list]] of Object.entries(OPTIONS)) draft[k] = Math.floor(Math.random() * list.length)
            paint()
        }
        cancel.onclick = close
    }
    const editBtn = Object.assign(document.createElement('button'), { type: 'button', textContent: '🎨 کرکتر من', className: 'look-open', onclick: edit })
    canvas.before(editBtn)

    function status(p) {
        const me = p.u.id === getCurrentUser().id, online = me || isOnline(p.u.id)
        if (online === p.online) return
        p.online = online
        if (p.tag) { p.root.remove(p.tag); p.tag.material.map.dispose(); p.tag.material.dispose() }
        p.tag = label(me ? `${p.u.name} (من)` : online ? p.u.name : `${p.u.name} 💤`, online ? '#7dffb0' : '#b9b9c9')
        p.tag.position.y = online ? 2.6 : 1.2
        p.tag.userData.id = p.u.id
        p.root.add(p.tag)
        // آفلاین‌ها گوشهٔ اتاق دراز می‌کشند
        p.body.rotation.x = online ? 0 : -Math.PI / 2
        p.body.position.set(0, online ? 0 : .35, online ? 0 : .8)
        if (!online) p.root.position.set(-2.6 + p.i * 1.2, 0, 2.6)
        else p.root.position.set(Math.sin(p.i * 1.26) * 2, 0, Math.cos(p.i * 1.26) * 2)
        p.target.copy(p.root.position)
    }

    let yaw = .28, down = null, focus = null
    const look = new T.Vector3(0, .8, 0), ray = new T.Raycaster()
    canvas.addEventListener('pointerdown', e => { down = { x: e.clientX, start: e.clientX, y: e.clientY }; canvas.setPointerCapture(e.pointerId) })
    canvas.addEventListener('pointermove', e => { if (down) { yaw = Math.max(-.15, Math.min(1.4, yaw - (e.clientX - down.x) * .006)); down.x = e.clientX } })
    canvas.addEventListener('pointercancel', () => down = null)
    canvas.addEventListener('pointerup', e => {
        const tap = down && Math.hypot(e.clientX - down.start, e.clientY - down.y) < 8
        down = null
        if (!tap || focus) return
        const r = canvas.getBoundingClientRect()
        ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera)
        const hit = ray.intersectObjects(people.filter(p => p.root.visible).map(p => p.root), true)[0]
        const p = hit && people.find(x => x.u.id === hit.object.userData.id)
        if (!p) return
        if (p.u.id === getCurrentUser().id) return edit()
        focus = p
        setTimeout(() => {
            focus = null
            if (!pane.classList.contains('active')) return
            document.querySelector('[data-tab=chat]').click()
            window.switchToPrivateChat?.(p.u.id, p.u.name)
        }, calm ? 0 : 750)
    })

    let last = 0
    const want = new T.Vector3()
    renderer.setAnimationLoop(now => {
        if (!pane.classList.contains('active') || document.hidden || !getCurrentUser()) return
        const dt = Math.min((now - last) / 1000, .05); last = now
        const w = canvas.clientWidth, h = canvas.clientHeight
        if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
            renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix()
        }
        const filter = document.querySelector('[data-gender].on')?.dataset.gender || 'all'
        for (const p of people) {
            status(p)
            p.root.visible = filter === 'all' || p.u.gender === filter
            const shut = !p.online || (!calm && (now / 1000 + p.i * 1.7) % 4 < .13)
            p.eyes.forEach(e => e.scale.y = shut ? .12 : 1)
            if (!p.online) continue
            let walking = false
            if (!calm && p !== focus) {
                const d = want.copy(p.target).sub(p.root.position)
                if (d.length() > .08) {
                    walking = true
                    p.root.position.addScaledVector(d.normalize(), dt * .7)
                    p.root.rotation.y = Math.atan2(d.x, d.z)
                } else if ((p.rest -= dt) < 0) {
                    p.rest = 2 + Math.random() * 4
                    p.target.set(Math.random() * 6 - 3, 0, Math.random() * 5 - 2.5)
                }
            }
            if (!walking) p.root.rotation.y += (yaw - p.root.rotation.y) * .08
            const swing = walking ? Math.sin(now / 130) * .65 : 0
            p.legs[0].rotation.x = swing; p.legs[1].rotation.x = -swing
            p.arms[0].rotation.x = -swing; p.arms[1].rotation.x = swing
            // دست تکان دادن
            const waving = !walking && !calm && (p === focus || (now / 1000 + p.i * 2.3) % 9 < 1.6)
            p.arms[1].rotation.z = waving ? 2.5 + Math.sin(now / 110) * .35 : .12
            p.arms[0].rotation.z = -.12
        }
        // دوربین: روی گوشی باریک عقب‌تر، هنگام انتخاب زوم
        const dist = focus ? 4 : Math.max(11.5, 10 / camera.aspect)
        const to = focus ? want.copy(focus.root.position).setY(1.3) : want.set(0, .8, 0)
        look.lerp(to, .09)
        const next = new T.Vector3(look.x + Math.sin(yaw) * dist, look.y + dist * (focus ? .15 : .55), look.z + Math.cos(yaw) * dist)
        camera.position.lerp(next, camera.position.lengthSq() ? .09 : 1)
        camera.lookAt(look)
        renderer.render(scene, camera)
    })
}
// اگر WebGL نبود، همان لابی ساده می‌ماند
const wait = setInterval(() => { if (getCurrentUser()) { clearInterval(wait); start().catch(e => { console.warn(e); pane.classList.remove('has-3d'); document.getElementById('lobby-3d')?.remove() }) } }, 200)
