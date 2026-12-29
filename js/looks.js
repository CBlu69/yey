// ظاهر کرکترها: گزینه‌ها و ذخیره (Supabase + کش محلی)
import { supabase } from './supabase.js'
import { USERS_DATABASE } from './config.js'

export const OPTIONS = {
    skin: ['پوست', [0xffdbc4, 0xf3c4a0, 0xe0a878, 0xc68655, 0x9a6240, 0x6b4028]],
    hairStyle: ['مدل مو', ['کوتاه', 'بلند', 'تیغ‌تیغی', 'گوجه‌ای', 'کچل']],
    hair: ['رنگ مو', [0x1c1411, 0x3a2418, 0x6b2f1c, 0xb9772f, 0x241a2e, 0xf2d16b, 0xd9d9e3, 0xff5fa8, 0x3aa0ff]],
    shirt: ['لباس', [0x6c5ce7, 0xc90c0c, 0x0051ff, 0x00f7ff, 0x2ecc71, 0xffb020, 0xff5fa8, 0xf4f4f8, 0x22222c]],
    outfit: ['استایل', ['شلوار', 'دامن']],
    pants: ['رنگ شلوار', [0x2a2f4a, 0x14121a, 0x3b6ea8, 0x8a6a4a, 0x5a6b3a, 0xe8e8ee]],
    hat: ['کلاه', ['بدون', 'کپ', 'تاج', 'زمستونی', 'پاپیون']],
    glasses: ['عینک', ['بدون', 'گرد', 'آفتابی']]
}

export function defaultLook(u) {
    const i = Object.values(USERS_DATABASE).findIndex(x => x.id === u.id), f = u.gender === 'f'
    const shirt = OPTIONS.shirt[1].indexOf(parseInt(u.color.slice(1), 16))
    return { skin: 1, hairStyle: f ? 1 : 0, hair: i, shirt: Math.max(shirt, 0), outfit: f ? 1 : 0, pants: 0, hat: f ? 4 : 0, glasses: 0 }
}
// فقط مقدارهای معتبر پذیرفته می‌شوند
export const clean = (u, look) => Object.fromEntries(Object.entries(defaultLook(u)).map(([k, d]) => [k, OPTIONS[k][1][look?.[k]] !== undefined ? look[k] : d]))

const KEY = 'yey-looks'
export let looks = {}
try { looks = JSON.parse(localStorage.getItem(KEY)) || {} } catch {}
const keep = () => { try { localStorage.setItem(KEY, JSON.stringify(looks)) } catch {} }

export async function loadLooks() {
    const { data, error } = await supabase.from('character_looks').select('user_id,look')
    if (error || !data) return
    for (const row of data) looks[row.user_id] = row.look
    keep()
}
export async function saveLook(id, look) {
    looks[id] = look; keep()
    const { error } = await supabase.from('character_looks').upsert({ user_id: id, look })
    return !error
}
