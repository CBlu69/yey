import { USERS_DATABASE } from './config.js'
import { getCurrentUser } from './auth.js'
import { isOnline } from './presence.js'
import { OPTIONS, KNIGHTS, clean, looks, loadLooks, saveLook } from './looks.js'

const pane = document.getElementById('tab-lobby'), flat = document.getElementById('lobby-room')
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches

const phone = matchMedia('(pointer: coarse)').matches

async function start() {
    const T = await import('./vendor/three.module.min.js')
    const { GLTFLoader } = await import('./vendor/GLTFLoader.js')
    const { mergeGeometries } = await import('./vendor/BufferGeometryUtils.js')
    const { RoundedBoxGeometry } = await import('./vendor/RoundedBoxGeometry.js')
    const { buildHall } = await import('./hall.js')
    const renderer = new T.WebGLRenderer({ antialias: !phone, alpha: true, powerPreference: 'high-performance' })
    renderer.setPixelRatio(Math.min(devicePixelRatio, phone ? 1.25 : 2))
    renderer.shadowMap.enabled = !phone
    renderer.shadowMap.type = T.PCFSoftShadowMap
    renderer.outputColorSpace = T.SRGBColorSpace
    renderer.toneMapping = T.ACESFilmicToneMapping
    renderer.toneMappingExposure = 1
    const canvas = renderer.domElement
    canvas.id = 'lobby-3d'
    flat.before(canvas)
    pane.classList.add('has-3d')

    const scene = new T.Scene(), camera = new T.PerspectiveCamera(30, 1, .1, 100)
    const ambient = buildHall(T, scene, renderer)

    function label(text, color) {
        const c = document.createElement('canvas'); c.width = 320; c.height = 80
        const g = c.getContext('2d')
        g.fillStyle = 'rgba(8,8,16,.82)'; g.beginPath(); g.roundRect?.(8, 8, 304, 64, 32); g.fill()
        g.font = '700 34px Vazirmatn, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'
        g.fillStyle = color; g.fillText(text, 160, 42)
        const texture = new T.CanvasTexture(c); texture.colorSpace = T.SRGBColorSpace
        const s = new T.Sprite(new T.SpriteMaterial({ map: texture, depthTest: false }))
        s.scale.set(.66, .165, 1); return s
    }

    const gltf = new GLTFLoader(), textures = new T.TextureLoader(), clips = {}
    const load = url => gltf.loadAsync(url)
    const clip = name => clips[name] ||= load(`assets/3d/${name}.glb`).then(g => { const c = g.animations[0]; c.tracks = c.tracks.filter(t => t.name.endsWith('.quaternion')); return c })
    const tex = (name, color) => textures.loadAsync(`assets/3d/${name}.webp`).then(t => { t.flipY = false; t.anisotropy = 8; if (color) t.colorSpace = T.SRGBColorSpace; return t })
    const release = body => { body.traverse(o => { o.geometry?.dispose(); o.material?.map?.dispose(); o.material?.normalMap?.dispose(); o.material?.dispose(); o.skeleton?.dispose() }); body.clear() }
    // طرح اختصاصی هر نفر؛ speed و head باعث می‌شود حرکت‌ها یکسان نباشند
    const STYLE = {
        user_001: { h: 1.85, w: 1, torso: 0x34353a, legs: 0x3a3b40, feet: 0xaaa69c, hands: 0x8d8a84, line: 0x9b978e, kit: 'cloak', clip: 'm_idle_02', speed: .85, head: .18 },
        user_002: { h: 1.85, w: 1.07, torso: 0x232b3b, legs: 0x75644c, feet: 0x17181c, hands: 0x1d1d22, line: 0x11131a, kit: 'ranger', clip: 'm_idle_03', speed: 1, head: .3 },
        user_003: { h: 1.65, w: .96, torso: 0x121114, legs: 0x141316, feet: 0x0c0c0e, hands: 0x101012, arm: 0xc99478, line: 0x34343c, hair: 0x0d0b0c, streak: 0xc0101c, kit: 'ops', clip: 'f_idle_02', speed: .9, head: .22 },
        user_004: { h: 1.65, w: .93, torso: 0x78102c, legs: 0x70102a, feet: 0x22141a, hands: 0x17151a, arm: 0x1b1a20, line: 0xd8a0ac, hair: 0x7c0d2b, kit: 'pilot', clip: 'f_idle_04', speed: 1.12, head: .35 },
        user_005: { h: 1.75, w: 1.14, torso: 0xb9bec6, legs: 0xb9bec6, feet: 0xaeb3bb, hands: 0x9aa0aa, line: 0x20232a, metal: .7, kit: 'robot', clip: 'm_idle_05', speed: .75, head: .12 }
    }
    const rgb = (look, k) => look[k] ? new T.Color(OPTIONS[k][1][look[k]]) : null
    const num = c => new T.Color(c ?? 0)
    // لباس فضایی: رنگ هر ناحیه از روی استخوان‌ها و خطوط درز روی آن
    function paint(mesh, material, s, look, eyeY, part) {
        const bones = mesh.skeleton.bones, idx = mesh.geometry.attributes.skinIndex, v = new T.Vector3()
        const region = new Float32Array(idx.count), wpos = new Float32Array(idx.count * 3)
        for (let i = 0; i < idx.count; i++) {
            const n = bones[idx.getX(i)]?.name || ''
            mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld)
            wpos.set([v.x, v.y - eyeY, v.z], i * 3)
            region[i] = /Spine|Clavicle/.test(n) ? 1 : /UpperArm/.test(n) ? 4 : /Forearm|Hand|Finger/.test(n) ? 5 : /Pelvis|Thigh/.test(n) ? 2 : /Calf/.test(n) ? (v.y < .27 ? 3 : 2) : /Foot|Toe/.test(n) ? 3 : 0
        }
        mesh.geometry.setAttribute('region', new T.BufferAttribute(region, 1))
        mesh.geometry.setAttribute('wpos', new T.BufferAttribute(wpos, 3))
        const torso = rgb(look, 'shirt') || num(s.torso), legs = rgb(look, 'pants') || num(s.legs), skin = rgb(look, 'skin'), hair = rgb(look, 'hair') || (s.hair !== undefined ? num(s.hair) : null)
        const streak = !look.hair && s.streak, robot = s.kit === 'robot'
        material.onBeforeCompile = sh => {
            Object.assign(sh.uniforms, Object.fromEntries(Object.entries({ uT: torso, uL: legs, uF: num(s.feet), uH: num(s.hands), uA: s.arm !== undefined ? num(s.arm) : torso, uN: num(s.line), uS: skin || num(), uR: hair || num(), uK: num(streak || 0) }).map(([k, value]) => [k, { value }])))
            sh.vertexShader = 'attribute float region; attribute vec3 wpos; varying float vR; varying vec3 vP;\n' + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvR = region; vP = wpos;')
            sh.fragmentShader = 'uniform vec3 uT,uL,uF,uH,uA,uN,uS,uR,uK; varying float vR; varying vec3 vP;\n' + sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
                float lum = dot(diffuseColor.rgb, vec3(.299, .587, .114));
                ${part === 'body' ? `
                if (vR > .5) {
                    vec3 c = vR < 1.5 ? uT : vR < 2.5 ? uL : vR < 3.5 ? uF : vR < 4.5 ? uA : uH;
                    float seam = step(.975, fract(vP.y * 4.5 + abs(vP.x) * 2.5));
                    ${robot ? 'if (abs(vP.x) < .11 && vP.y < -.33 && vP.y > -.62) c = uN;' : ''}
                    diffuseColor.rgb = mix(c, uN, min(seam, 1.) * (vR > 3.5 && vR < 4.5 ? 0. : .45)) * (.7 + lum * 1.2);
                }` : `
                bool isHair = ${part === 'hair' ? 'vP.y > .025 || vP.y < -.05' : '(vP.y > .065 || vP.z < -.02) && lum < .1'};
                ${robot ? 'diffuseColor.rgb = uT;' : `if (isHair) { ${hair ? 'diffuseColor.rgb = uR * (.45 + lum * 5.);' : ''} ${streak ? 'if (vP.y > .0 && vP.z > -.01 && sin(vP.x * 190.) > .35) diffuseColor.rgb = uK * (.6 + lum * 4.);' : ''} }`}`}
                ${skin ? 'if (!isHair && vR < .5) diffuseColor.rgb = uS * (lum / .36);'.replace('!isHair && ', part === 'body' ? '' : '!isHair && ') : ''}`)
        }
        material.customProgramCacheKey = () => [part, robot, Boolean(skin), hair ? 1 : 0, Boolean(streak)].join()
    }
    // تجهیزات سه‌بعدی هر طرح، متصل به استخوان‌ها
    function equip(kit, body, bone, look) {
        const std = (color, metalness = .6, roughness = .4) => new T.MeshStandardMaterial({ color, metalness, roughness, side: T.DoubleSide })
        const lit = c => new T.MeshStandardMaterial({ color: 0, emissive: c, emissiveIntensity: 3 })
        const at = n => body.worldToLocal(bone(n).getWorldPosition(new T.Vector3()))
        const put = (b, geo, m, x = 0, y = 0, z = 0) => { const o = new T.Mesh(geo, m); o.position.copy(at(b)).add(new T.Vector3(x, y, z)); o.castShadow = true; body.add(o); body.updateMatrixWorld(true); bone(b).attach(o); return o }
        const plate = (w, h, d) => new RoundedBoxGeometry(w, h, d, 3, Math.min(w, h, d) * .4)
        const ball = (r, ...a) => new T.SphereGeometry(r, 32, 20, ...a)
        const eye = bone('LEye') && bone('REye') ? at('LEye').add(at('REye')).multiplyScalar(.5).sub(at('Head')) : new T.Vector3(0, .06, .08)
        const hx = eye.x, hy = eye.y, hz = eye.z - .075
        const sides = f => ['L', 'R'].forEach(s => f(s, Math.sign(at(s + '_UpperArm').x - at('Spine2').x) || 1))
        const belt = c => { put('Pelvis', new T.TorusGeometry(.145, .026, 8, 40), std(c), 0, .05).rotation.x = Math.PI / 2; for (const x of [-.11, 0, .11]) put('Pelvis', plate(.075, .09, .05), std(c), x, .04, .15) }
        if (kit === 'cloak') {
            const cloth = std(0x3c3b3e, 0, .95)
            put('Spine2', new T.CylinderGeometry(.2, .44, 1.15, 40, 8, true, Math.PI * .28, Math.PI * 1.44), cloth, 0, -.4, -.03)
            put('Head', ball(.128, Math.PI * .78, Math.PI * 1.44), cloth, hx, hy + .015, hz).scale.set(1, 1.15, 1.1)
            put('Head', ball(.1), std(0x141519, .8, .35), hx, hy - .02, hz + .01).scale.set(.95, 1.12, 1.05)
            for (const x of [-.022, 0, .022]) put('Head', plate(.008, .055, .008), std(0x777872), hx + x, hy - .055, hz + .122)
            belt(0x6d6a62); sides((s, d) => put(s + '_Calf', plate(.085, .15, .06), std(0xaaa69c), 0, -.05, .065))
        }
        if (kit === 'ranger') {
            const shell = std(0x4a5560, .85, .3)
            put('Head', ball(.115), shell, hx, hy - .005, hz).scale.set(1, 1.15, 1.08)
            put('Head', ball(.118, Math.PI * .18, Math.PI * .64, Math.PI * .38, Math.PI * .17), new T.MeshStandardMaterial({ color: 0x3a1c00, emissive: 0xff8c10, emissiveIntensity: .9, metalness: .8, roughness: .12 }), hx, hy - .005, hz).scale.set(1, 1.15, 1.08)
            put('Neck', new T.TorusGeometry(.095, .034, 10, 32), std(0x232b3b, .1, .9)).rotation.x = Math.PI / 2 + .25
            for (const x of [-.09, .09]) put('Spine2', plate(.09, .08, .035), std(0x2c354a, .1, .85), x, .01, .135)
            belt(0x1b1c20); sides((s, d) => { put(s + '_Calf', plate(.12, .13, .08), std(0x15161a), 0, 0, .065); put(s + '_Thigh', plate(.07, .17, .1), std(0x1b1c20), d * .09, -.18) })
        }
        if (kit === 'ops') {
            belt(0x202026); sides((s, d) => { put(s + '_UpperArm', new T.TorusGeometry(.043, .012, 8, 24), std(0x0c0c10), d * .06, -.1).rotation.x = Math.PI / 2; put(s + '_Hand', ball(.014), lit(0x2affc8), 0, .02, .035) })
        }
        if (kit === 'pilot') {
            sides((s, d) => { put(s + '_UpperArm', plate(.1, .07, .11), std(0x8d1634, .7, .25), d * .025, .015); put(s + '_Calf', plate(.085, .12, .055), std(0x2a1a20), 0, -.02, .055) })
            put('Spine2', plate(.05, .012, .01), lit(0xffd6de), 0, .03, .135); belt(0x241318)
        }
        if (kit === 'robot') {
            const white = std(0xc4c9d1, .75, .35), joint = std(0x1b1d23, .8, .4)
            put('Head', ball(.11), white, hx, hy - .005, hz).scale.set(.98, 1.18, 1.08)
            for (const x of [-.034, .034]) put('Head', ball(.014), lit(0xdff6ff), hx + x, hy, hz + .118)
            for (const x of [-.085, .085]) put('Spine2', plate(.16, .14, .08), white, x, 0, .11)
            sides((s, d) => {
                put(s + '_UpperArm', ball(.07), white, d * .02, 0)
                for (const [b, z] of [['_Forearm', 0], ['_Calf', .06]]) put(s + b, new T.CylinderGeometry(.052, .052, .13, 24), joint, 0, 0, z).rotation.z = Math.PI / 2
                put(s + '_Calf', plate(.11, .24, .08), white, 0, -.2, .04)
            })
        }
        if (look.glasses) for (const x of [-.033, .033]) put('Head', new T.TorusGeometry(.025, .003, 8, 32), std(0x0c0c0c), hx + x, hy, hz + .14)
        if (look.hat) put('Head', new T.TorusGeometry(.1, .014, 8, 32), std(OPTIONS.shirt[1][look.hat + 1], .8, .3), hx, hy + .12, hz).rotation.x = Math.PI / 2
    }
    async function dress(u, body, look) {
        const ticket = body.userData.ticket = (body.userData.ticket || 0) + 1
        const g = u.gender === 'f' ? 'f' : 'm', mine = !look.hairStyle, k = mine ? u.id : g + look.hairStyle, s = STYLE[u.id]
        const knight = mine && KNIGHTS[u.id]
        if (knight) {
            const model = (await load(`assets/3d/${knight.file}.glb`)).scene
            if (body.userData.ticket !== ticket) return null
            release(body); body.scale.set(1, 1, 1)
            model.rotation.y = knight.ry || 0; model.updateMatrixWorld(true)
            const bounds = new T.Box3().setFromObject(model, true), size = bounds.getSize(new T.Vector3()), mid = bounds.getCenter(new T.Vector3())
            const scale = knight.h / size.y, holder = new T.Group(), tint = rgb(look, 'shirt')
            model.position.set(-mid.x, -bounds.min.y, -mid.z)
            model.traverse(o => {
                if (!o.isMesh) return
                o.castShadow = o.receiveShadow = true; o.frustumCulled = false
                if (tint) o.material.color.lerp(tint, .6)
            })
            holder.scale.setScalar(scale); holder.add(model)
            // بدن شوالیه (نه شمشیر و گرگ) وسط جایگاه قرار می‌گیرد
            holder.position.x = -knight.x
            body.add(holder)
            return { mixer: null, idle: null, wave: null, neck: null, chest: null, statue: holder, base: scale }
        }
        // مدل اختصاصی آراد (بدون اسکلت، پس ثابت است)
        if (mine && u.id === 'user_005') {
            const custom = (await load('assets/3d/arad_custom.glb')).scene
            if (body.userData.ticket !== ticket) return null
            release(body); body.scale.set(1, 1, 1)
            const bounds = new T.Box3().setFromObject(custom), size = bounds.getSize(new T.Vector3()), mid = bounds.getCenter(new T.Vector3())
            const k = s.h / size.y, holder = new T.Group()
            custom.position.set(-mid.x, -bounds.min.y, -mid.z)
            custom.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true })
            holder.scale.setScalar(k); holder.add(custom); body.add(holder)
            return { mixer: null, idle: null, wave: null, neck: null, chest: null, statue: holder, base: k }
        }
        const [model, idle, wave, bc, hc, bn, hn, op] = await Promise.all([load(`assets/3d/${k}.glb`), clip(s.clip), clip(`${g}_wave`).catch(() => null),
            tex(`${k}_body_color`, true), tex(`${k}_head_color`, true), tex(`${k}_body_normal`), tex(`${k}_head_normal`), tex(`${k}_opacity_color`, true)])
        if (body.userData.ticket !== ticket) return null
        release(body); body.scale.set(1, 1, 1)
        const root = model.scene; root.updateMatrixWorld(true)
        const bone = n => root.getObjectByName('Bip01_' + n) || root.getObjectByName('Bip01 ' + n) || root.getObjectByName('Bip01_' + n.replace('_', '_')) 
        const eyeY = bone('LEye')?.getWorldPosition(new T.Vector3()).y ?? 1.65, tall = new T.Box3().setFromObject(root, true).max.y
        root.traverse(o => {
            if (!o.isMesh) return
            o.castShadow = o.receiveShadow = true; o.frustumCulled = false
            const name = o.material.name, part = name.includes('opacity') ? 'hair' : name.includes('head') ? 'head' : 'body'
            o.material.dispose()
            o.material = part === 'hair' ? new T.MeshStandardMaterial({ map: op, alphaTest: .35, side: T.DoubleSide, roughness: .55 })
                : new T.MeshPhysicalMaterial({ map: part === 'head' ? hc : bc, normalMap: part === 'head' ? hn : bn, roughness: part === 'head' ? .52 : mine && s.metal ? .32 : .55, metalness: mine && part === 'body' ? s.metal || .12 : 0 })
            if (o.isSkinnedMesh && mine) paint(o, o.material, s, look, eyeY, part)
            if (part === 'hair' && mine && ['cloak', 'ranger', 'robot'].includes(s.kit)) o.visible = false
        })
        body.add(root); body.updateMatrixWorld(true)
        if (mine) equip(s.kit, body, bone, look)
        const mixer = new T.AnimationMixer(root), idling = mixer.clipAction(idle)
        idling.play(); idling.timeScale = s.speed; idling.time = Math.random() * idle.duration; mixer.update(0)
        const waving = wave && mixer.clipAction(wave).setLoop(T.LoopOnce)
        const size = s.h / tall; body.scale.set(size * s.w, size, size * s.w)
        return { statue: null, mixer, idle: idling, wave: waving, neck: bone('Head'), chest: bone('Spine2') }
    }
    // ترتیب: مهدی، صادق، نامیرا، هلیا، آراد
    const WIDE = [[.95, .15], [-.95, .15], [-2.75, -.6], [2.15, -.4], [3.15, -1]]
    const TALL = [[.75, .5], [-.38, -.05], [-1.1, -2.1], [.3, -2.6], [1.4, -1.9]]
    let spots = innerWidth < innerHeight ? TALL : WIDE
    const height = id => KNIGHTS[id]?.h || STYLE[id].h
    const people = Object.values(USERS_DATABASE).map((u, i) => {
        const root = new T.Group(), body = new T.Group()
        const hit = new T.Mesh(new T.CylinderGeometry(.34, .34, 1.8, 8), new T.MeshBasicMaterial({ visible: false }))
        hit.position.y = .9; hit.userData.id = u.id
        const ring = new T.Mesh(new T.TorusGeometry(.38, .012, 6, 64), new T.MeshBasicMaterial({ color: 0x39d5ff, transparent: true, opacity: .25 }))
        ring.rotation.x = Math.PI / 2; ring.position.y = .04
        root.add(body, hit, ring); scene.add(root)
        // گوشی سایهٔ زنده ندارد؛ یک لکهٔ تیره زیر پا
        if (phone) { const shade = new T.Mesh(new T.CircleGeometry(.45, 24), new T.MeshBasicMaterial({ color: 0, transparent: true, opacity: .4, depthWrite: false })); shade.rotation.x = -Math.PI / 2; shade.position.y = .025; root.add(shade) }
        return { u, root, body, ring, look: null, i, mixer: null, next: 5 + i * 4, tag: null, online: null }
    })
    function place(p) {
        const [x, z] = spots[p.i]
        p.root.position.set(x, 0, p.online ? z : z - .4); p.root.rotation.y = -x * .08
    }
    function apply(p, look) {
        if (JSON.stringify(look) === JSON.stringify(p.look)) return
        p.look = look
        return dress(p.u, p.body, look).then(r => r && Object.assign(p, r, { waving: false })).catch(e => { console.warn(e); p.look = null })
    }
    const loading = Object.assign(document.createElement('p'), { className: 'hall-loading', textContent: 'دارن جمع می‌شن…' })
    canvas.after(loading)
    Promise.allSettled(people.map(p => { place(p); return apply(p, clean(p.u, looks[p.u.id])) })).then(() => loading.remove())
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
        view.setPixelRatio(Math.min(devicePixelRatio, 2)); view.outputColorSpace = T.SRGBColorSpace; view.toneMapping = T.ACESFilmicToneMapping
        view.setSize(240, 220, false)
        const stage = new T.Scene(), eye = new T.PerspectiveCamera(36, 240 / 220, .1, 20), body = new T.Group()
        const lamp = new T.DirectionalLight(0xffffff, 2); lamp.position.set(2, 4, 4)
        stage.add(new T.HemisphereLight(0xffffff, 0x332255, 1.8), lamp, body)
        lamp.intensity = 2.5
        let mixer = null, prev = 0
        const rows = wrap.querySelector('.look-rows')
        const paint = () => {
            const knight = KNIGHTS[me.u.id] && !draft.hairStyle
            eye.position.set(0, knight ? 1.2 : 1.35, knight ? 4.4 : 2.3); eye.lookAt(0, knight ? 1.1 : 1.3, 0)
            dress(me.u, body, draft).then(r => r && (mixer = r.mixer))
            rows.replaceChildren(...Object.entries(OPTIONS).filter(([key]) => !knight || key === 'hairStyle' || key === 'shirt').map(([key, [name, values]]) => {
                const title = KNIGHTS[me.u.id] && key === 'hairStyle' ? 'ظاهر' : knight && key === 'shirt' ? 'رنگ لباس' : name
                const list = KNIGHTS[me.u.id] && key === 'hairStyle' ? ['ویژه', ...values.slice(1)] : values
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
        view.setAnimationLoop(now => { body.rotation.y = calm ? 0 : Math.sin(now / 1800) * .45; if (!calm) mixer?.update(Math.min((now - prev) / 1000, .05)); prev = now; view.render(stage, eye) })
        const close = () => {
            view.setAnimationLoop(null)
            body.userData.ticket = NaN; release(body)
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
    const editBtn = document.getElementById('look-btn')
    editBtn.onclick = edit; editBtn.hidden = false
    const tools = document.createElement('div')
    tools.className = 'lobby-tools'
    tools.dataset.credit = '1'
    for (const [textContent, href] of [['Artorias & Sif: 9S، CC BY 4.0', 'https://sketchfab.com/3d-models/knight-artorias-and-great-grey-wolf-sif-bdf57355f95a420fa0c5b3e924bea16d'], ['The Forgotten Knight: dark_igorek، CC BY 4.0', 'https://sketchfab.com/3d-models/the-forgotten-knight-d14eb14d83bd4e7ba7cbe443d76a10fd']])
        tools.append(Object.assign(document.createElement('a'), { href, textContent, target: '_blank', rel: 'noopener' }))
    tools.append(Object.assign(document.createElement('a'), { href: 'https://sketchfab.com/3d-models/ironvex-the-bronze-colossus-b9624e5b205f4da8b732ac7b76f06179', target: '_blank', rel: 'noopener', textContent: 'IRONVEX: Atahan3D، CC BY 4.0 (سبک‌شده)' }))
    tools.append(...['#lobby-count', '.lobby-bar', '#lobby-group'].map(q => pane.querySelector(q)).filter(Boolean))
    document.querySelector('nav.bottom-nav .drawer-tools')?.before(tools)

    function status(p) {
        const me = p.u.id === getCurrentUser().id, online = me || isOnline(p.u.id)
        if (online === p.online) return
        p.online = online
        if (p.tag) { p.root.remove(p.tag); p.tag.material.map.dispose(); p.tag.material.dispose() }
        p.tag = label(me ? `${p.u.name} (من)` : online ? p.u.name : `${p.u.name} 💤`, online ? '#7dffb0' : '#b9b9c9')
        p.tag.position.y = height(p.u.id) + .22
        p.root.add(p.tag)
        // آفلاین‌ها عقب‌تر و بی‌حرکت می‌ایستند
        place(p)
    }

    let yaw = 0, pitch = .06, zoom = 1, focus = null
    const look = new T.Vector3(0, 1.05, -.3), ray = new T.Raycaster(), points = new Map()
    const card = Object.assign(document.createElement('div'), { className: 'crew-card', hidden: true })
    const title = document.createElement('strong'), chat = Object.assign(document.createElement('button'), { type: 'button' }), back = Object.assign(document.createElement('button'), { type: 'button', textContent: 'بستن' })
    card.append(title, chat, back); canvas.after(card)
    const unfocus = () => { focus = null; card.hidden = true }
    back.onclick = unfocus
    chat.onclick = () => {
        const p = focus; unfocus()
        if (p.u.id === getCurrentUser().id) return edit()
        document.querySelector('[data-tab=chat]').click()
        window.switchToPrivateChat?.(p.u.id, p.u.name)
    }
    canvas.addEventListener('pointerdown', e => { points.set(e.pointerId, { x: e.clientX, y: e.clientY, sx: e.clientX, sy: e.clientY }); canvas.setPointerCapture(e.pointerId) })
    canvas.addEventListener('pointermove', e => {
        const d = points.get(e.pointerId); if (!d) return
        if (points.size === 2) {
            const o = [...points.values()].find(q => q !== d)
            zoom = Math.max(.55, Math.min(1.3, zoom * Math.hypot(d.x - o.x, d.y - o.y) / (Math.hypot(e.clientX - o.x, e.clientY - o.y) || 1)))
        } else {
            yaw = Math.max(-.8, Math.min(.8, yaw - (e.clientX - d.x) * .005))
            pitch = Math.max(-.03, Math.min(.4, pitch + (e.clientY - d.y) * .003))
        }
        d.x = e.clientX; d.y = e.clientY
    })
    canvas.addEventListener('wheel', e => { e.preventDefault(); zoom = Math.max(.55, Math.min(1.3, zoom + e.deltaY * .001)) }, { passive: false })
    canvas.addEventListener('pointercancel', e => points.delete(e.pointerId))
    canvas.addEventListener('pointerup', e => {
        const d = points.get(e.pointerId); points.delete(e.pointerId)
        if (!d || points.size || Math.hypot(e.clientX - d.sx, e.clientY - d.sy) > 8) return
        const r = canvas.getBoundingClientRect()
        ray.setFromCamera(new T.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), camera)
        const hit = ray.intersectObjects(people.filter(p => p.root.visible).map(p => p.root.children[1]))[0]
        const p = hit && people.find(x => x.u.id === hit.object.userData.id)
        if (!p) return unfocus()
        focus = p; card.hidden = false; p.next = 0
        const me = p.u.id === getCurrentUser().id
        title.textContent = `${p.u.name}${p.online ? '' : ' (آفلاین)'}`
        chat.textContent = me ? 'ویرایش کرکتر' : 'پیام خصوصی'
    })

    let last = 0
    const want = new T.Vector3()
    renderer.setAnimationLoop(now => {
        if (!pane.classList.contains('active') || document.hidden || !getCurrentUser() || (phone && now - last < 32)) return
        const dt = Math.min((now - last) / 1000, .05); last = now
        const w = canvas.clientWidth, h = canvas.clientHeight
        if (canvas.width !== Math.floor(w * renderer.getPixelRatio()) || canvas.height !== Math.floor(h * renderer.getPixelRatio())) {
            renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix()
        }
        const filter = document.querySelector('[data-gender].on')?.dataset.gender || 'all'
        for (const p of people) {
            status(p)
            p.tag.scale.set(.66, .165, 1).multiplyScalar(Math.max(1, camera.position.distanceTo(p.root.position) / 11))
            p.root.visible = filter === 'all' || p.u.gender === filter
            p.ring.material.opacity = p === focus ? 1 : p.online ? .3 : .06
            if (p.statue && !calm && p.online) p.statue.scale.y = p.base * (1 + Math.sin(now / 900) * .004)
            if (!p.mixer || calm) continue
            if (!p.online) { p.mixer.update(dt * .35); continue }
            // هر چند ثانیه یک بار دست تکان می‌دهد
            if (p.wave && (p === focus && !p.waving || (p.next -= dt) < 0)) {
                p.waving = true; p.next = 12 + Math.random() * 14
                p.wave.reset().play(); p.idle.crossFadeTo(p.wave, .5, false)
                setTimeout(() => { p.idle.reset().play(); p.wave.crossFadeTo(p.idle, .6, false); p.waving = false }, Math.max(1200, p.wave.getClip().duration * 1000 - 600))
            }
            p.mixer.update(dt)
            // تنفس و نگاه اختصاصی هر نفر؛ هنگام انتخاب رو به دوربین
            const t = now / 1000, st = STYLE[p.u.id]
            p.chest?.scale.setScalar(1 + Math.sin(t * 1.6 * st.speed + p.i) * .008)
            p.neck?.rotateX(Math.sin(t * .37 * st.speed + p.i * 2) * st.head * .3)
            p.root.rotation.y += ((p === focus ? yaw : -spots[p.i][0] * .08 + Math.sin(t * .21 + p.i * 1.9) * st.head * .4) - p.root.rotation.y) * .03
        }
        ambient(calm ? 0 : now / 1000)
        const tall = camera.aspect < .85
        const wanted = tall ? TALL : WIDE
        if (wanted !== spots) { spots = wanted; people.forEach(place) }
        const dist = (focus ? Math.max(4.6, 3.6 / camera.aspect) : tall ? 6.3 / camera.aspect : Math.max(7.6, 13 / camera.aspect)) * zoom
        const to = focus ? want.copy(focus.root.position).setY(height(focus.u.id) * .66) : want.set(0, tall ? 1.25 : 1.15, tall ? -.6 : -.3)
        look.lerp(to, .05)
        const lift = tall && !focus ? pitch + .07 : pitch
        const turn = yaw + (focus || calm ? 0 : Math.sin(now / 9000) * .035)
        const next = new T.Vector3(look.x + Math.sin(turn) * dist * Math.cos(lift), look.y + .2 + Math.sin(lift) * dist, look.z + Math.cos(turn) * dist * Math.cos(lift))
        camera.position.lerp(next, camera.position.lengthSq() ? .06 : 1)
        camera.lookAt(look)
        renderer.render(scene, camera)
    })
}
// اگر WebGL نبود، همان لابی ساده می‌ماند
const wait = setInterval(() => { if (getCurrentUser()) { clearInterval(wait); start().catch(e => { console.warn(e); pane.classList.remove('has-3d'); document.getElementById('lobby-3d')?.remove() }) } }, 200)
