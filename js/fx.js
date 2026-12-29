// افکت‌های سه‌بعدی: کج شدن کارت‌ها و آسمان ستاره‌ای
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches
if (!calm) {
    const CARDS = '.game-card,.expense-card,.memory-card,.today-memory-card,.balance-summary,.cal-event-card,.auth-container'
    let card = null
    const reset = () => { if (card) { card.style.transform = ''; card = null } }
    const tilt = e => {
        const el = e.target.closest?.(CARDS)
        if (el !== card) reset()
        if (!el || e.target.matches('input')) return
        card = el
        const r = el.getBoundingClientRect()
        const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5
        const max = el.matches('.game-card') ? 16 : 7
        el.style.transform = `perspective(800px) rotateX(${-y * max}deg) rotateY(${x * max}deg) translateZ(6px)`
    }
    addEventListener('pointermove', tilt, { passive: true })
    addEventListener('pointerdown', tilt, { passive: true })
    for (const type of ['pointerup', 'pointercancel']) addEventListener(type, reset)
}

// صحنهٔ سه‌بعدی: کره‌های شیشه‌ای با نورپردازی، بدون کتابخانه
const scene = document.createElement('canvas')
scene.id = 'scene'
document.body.prepend(scene)
const gl = scene.getContext('webgl', { antialias: false, powerPreference: 'low-power' })
if (gl) {
    const program = gl.createProgram()
    const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(program, s) }
    shader(gl.VERTEX_SHADER, 'attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}')
    shader(gl.FRAGMENT_SHADER, `precision mediump float;
    uniform vec2 r,m;uniform float t;uniform vec3 a;
    vec3 orb(vec3 col,vec2 p,vec2 c,float R,vec3 tint){
        vec2 d=p-c;float l=length(d);
        col+=tint*.10*exp(-3.*max(l-R,0.));
        if(l<R){
            vec3 n=vec3(d/R,sqrt(1.-l*l/(R*R)));
            vec3 L=normalize(vec3(-.6,.7,.6));
            float dif=max(dot(n,L),0.),spec=pow(max(dot(reflect(-L,n),vec3(0,0,1)),0.),40.),rim=pow(1.-n.z,3.);
            vec3 s=tint*(.06+.38*dif)+tint*rim*.7+spec*.55;
            col=mix(col,s,smoothstep(R,R-.008,l)*.85);
        }
        return col;
    }
    void main(){
        vec2 p=(gl_FragCoord.xy*2.-r)/min(r.x,r.y);
        vec3 col=vec3(.018,.022,.04)+a*.07*(1.-length(p-vec2(.3,.9))*.5);
        col=orb(col,p,vec2(-.75,.95+.07*sin(t*.31))+m*.04,.52,a);
        col=orb(col,p,vec2(.8,-.35+.1*sin(t*.23+2.))+m*.09,.34,a.brg);
        col=orb(col,p,vec2(-.45+.06*cos(t*.2),-1.15)+m*.14,.46,mix(a,vec3(.2,.7,1.),.6));
        gl_FragColor=vec4(col,1);
    }`)
    gl.linkProgram(program)
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(0)
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
    const u = n => gl.getUniformLocation(program, n)
    const [R, M, T, A] = ['r', 'm', 't', 'a'].map(u)
    let mx = 0, my = 0, last = 0
    const draw = (now = 0) => {
        const w = Math.round(innerWidth * .6), h = Math.round(innerHeight * .6)
        if (scene.width !== w || scene.height !== h) { scene.width = w; scene.height = h; gl.viewport(0, 0, w, h) }
        const hex = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()
        const rgb = /^#[0-9a-f]{6}$/i.test(hex) ? [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16) / 255) : [.49, .36, 1]
        gl.uniform2f(R, w, h)
        gl.uniform2f(M, mx, my)
        gl.uniform1f(T, now / 1000)
        gl.uniform3fv(A, rgb)
        gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    const loop = now => {
        requestAnimationFrame(loop)
        if (document.hidden || now - last < 33 || document.getElementById('tab-lobby')?.classList.contains('active')) return
        last = now
        draw(now)
    }
    addEventListener('pointermove', e => { mx = e.clientX / innerWidth * 2 - 1; my = 1 - e.clientY / innerHeight * 2 }, { passive: true })
    if (calm) { draw(); addEventListener('resize', () => draw()) } else requestAnimationFrame(loop)
}
