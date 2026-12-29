// بازی‌های دورهمی: همه دور هم، با یک گوشی
import { USERS_DATABASE } from './config.js'
const names = Object.keys(USERS_DATABASE)
const pick = a => a[Math.floor(Math.random() * a.length)]
const fa = n => n.toLocaleString('fa-IR')
const L = s => s.split('|')
const words = L('فیل|دندان‌پزشک|عروسی|فوتبال|پیتزا|خلبان|آسانسور|ماهیگیری|کوهنوردی|سلفی|کنکور|ترافیک|جارو برقی|پنگوئن|شعبده‌باز|اسکیت|هندوانه|کاراته')
const cats = L('میوه|شهر ایران|ماشین|حیوون|فیلم ایرانی|غذا|رنگ|وسیلهٔ آشپزخونه|خواننده|ورزش|کشور|برند گوشی')
const GAMES = [
    ['پانتومیم', 'اجرا کن، حرف نزن', '#7b45e0', () => pick(words), 60],
    ['پیشونی', 'گوشی رو بذار رو پیشونیت و حدس بزن', '#2579e8', () => pick(words), 60],
    ['ممنوعه', 'توضیح بده بدون کلمه‌های ممنوع', '#d9480f', () => pick(L('دریا — نگو: آب، موج، شنا|مدرسه — نگو: درس، معلم، کلاس|بستنی — نگو: سرد، قیفی، شیرین|هواپیما — نگو: پرواز، آسمون، خلبان|تولد — نگو: کیک، شمع، کادو')), 45],
    ['بمب', 'بگو و گوشی رو رد کن، تا نترکیده', '#c92a2a', () => `دسته: ${pick(cats)}`, 0],
    ['۳ تا بگو', 'پنج ثانیه وقت داری', '#0c8599', () => `${pick(names)}: سه تا ${pick(cats)} بگو`, 5],
    ['من هیچ‌وقت', 'هر کی انجام داده یه امتیاز منفی', '#5f3dc4', () => 'من هیچ‌وقت ' + pick(L('تو کلاس خوابم نبرده|پیام اشتباهی نفرستادم|به دروغ نگفتم تو راهم|غذای بقیه رو نخوردم|با صدای بلند آواز نخوندم|گوشیم تو آب نیفتاده'))],
    ['کی از همه بیشتر', 'با سه شماره همه اشاره کنن', '#a61e4d', () => 'کی از همه بیشتر ' + pick(L('دیر می‌رسه؟|می‌خوابه؟|خرج می‌کنه؟|احتمال داره معروف بشه؟|گوشی دستشه؟|زیر خنده می‌زنه؟'))],
    ['این یا اون', 'همه با هم انتخاب کنن', '#2b8a3e', () => pick(L('دریا یا جنگل؟|پیتزا یا کباب؟|پرواز یا نامرئی شدن؟|شب‌بیداری یا سحرخیزی؟|پول زیاد یا وقت زیاد؟'))],
    ['مافیا', 'نقش‌ها رو دست به دست ببینین', '#343a40', null],
    ['قرعه', 'امشب نوبت کیه؟', '#e67700', () => pick(names)],
    ['تاس', 'برای هر بازی رومیزی', '#1864ab', () => `${pick(L('⚀|⚁|⚂|⚃|⚄|⚅'))}  ${pick(L('⚀|⚁|⚂|⚃|⚄|⚅'))}`],
    ['سکه', 'شیر یا خط', '#846358', () => pick(['شیر', 'خط'])],
]
function open([title, help, , next, secs]) {
    const o = document.createElement('div'); o.className = 'modal-overlay party'
    o.innerHTML = '<div class="custom-modal"><h2></h2><p></p><div class="party-card"></div><div class="party-time"></div><div class="modal-buttons"><button class="modal-btn primary">شروع</button><button class="modal-btn cancel">بستن</button></div></div>'
    const [go, close] = o.querySelectorAll('button'), card = o.querySelector('.party-card'), time = o.querySelector('.party-time')
    o.querySelector('h2').textContent = title; o.querySelector('p').textContent = help
    let timer, roles = [], shown = false
    const stop = () => clearInterval(timer)
    close.onclick = () => { stop(); o.remove() }
    go.onclick = () => {
        stop(); time.textContent = ''
        if (!next) {
            if (shown) { shown = false; card.textContent = roles.length ? 'گوشی رو بده نفر بعد' : 'همه نقش دارن'; go.textContent = roles.length ? 'دیدن نقش' : 'دور جدید'; return }
            if (!roles.length) roles = ['مافیا', 'دکتر', 'کارآگاه', 'شهروند', 'شهروند'].sort(() => Math.random() - .5)
            card.textContent = roles.pop(); shown = true; go.textContent = 'پنهان کن'; return
        }
        card.textContent = next(); go.textContent = 'بعدی'
        card.animate([{ transform: 'rotateY(90deg)' }, { transform: 'none' }], 350)
        if (secs === undefined) return
        let left = secs || 15 + Math.floor(Math.random() * 30)
        const end = () => { stop(); time.textContent = secs ? 'وقت تمام!' : '💥 ترکید!'; navigator.vibrate?.(400) }
        const show = () => time.textContent = secs ? fa(left) : '💣'
        show()
        timer = setInterval(() => { if (!o.isConnected) return stop(); --left > 0 ? show() : end() }, 1000)
    }
    document.body.append(o)
}
const grid = document.querySelector('.games-grid')
for (const g of GAMES) {
    const b = document.createElement('div')
    b.className = 'game-card party-game'; b.style.setProperty('--c', g[2]); b.tabIndex = 0; b.setAttribute('role', 'button')
    b.innerHTML = '<h3></h3><p></p>'
    b.firstChild.textContent = g[0]; b.lastChild.textContent = g[1]
    b.onclick = () => open(g)
    grid?.append(b)
}
