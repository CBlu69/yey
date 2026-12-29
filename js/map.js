import { personIcon, pinIcon } from './lobby.js'
import { supabase } from './supabase.js'
import { getCurrentUser } from './auth.js'
import { USERS_DATABASE } from './config.js'

const profiles = Object.values(USERS_DATABASE)
const fa = n => new Intl.NumberFormat('fa-IR').format(n)
const markerPosition = ({lat,lng}) => [lat,lng]

export function initMap() {
    const user = getCurrentUser()
    const shareBtn = document.getElementById('share-location-btn')
    const pinBtn = document.getElementById('add-pin-btn')
    const el = document.getElementById('map-container')
    if (!user || !shareBtn || !pinBtn || !el) return
    let map, ownMarker, until, watching, lastUpdate=0, refreshTimer, lastRefresh=0, sharingPending=false
    const markers = new Map(), pins = new Map()
    const position = () => new Promise((ok,no) => navigator.geolocation ? navigator.geolocation.getCurrentPosition(ok,no,{enableHighAccuracy:true,timeout:12000}) : no(new Error('geolocation')))
    const toast = (t,k='info') => window.showToast(t,k)
    const repaint = () => {
        const mins=until && Math.max(0, Math.ceil((Date.parse(until)-Date.now())/60000))
        shareBtn.textContent = mins ? `توقف اشتراک (${fa(mins)} دقیقه)` : 'اشتراک موقعیت'
        shareBtn.classList.toggle('danger-btn',Boolean(mins))
        shareBtn.disabled=sharingPending
    }
    function updateMine(coords, move=false) {
        if (!map) return
        const point=[coords.latitude,coords.longitude]
        if (ownMarker) ownMarker.setLatLng(point)
        else ownMarker=L.marker(point,{icon:personIcon(user.id,user.name,true),zIndexOffset:1000}).addTo(map)
        if (move) map.setView(point,16)
    }
    function popup(title, point, deletePin) {
        const root=document.createElement('div'), label=document.createElement('strong'), link=document.createElement('a');
        label.textContent=title; link.textContent='مسیریابی';link.target='_blank';link.rel='noopener noreferrer';
        link.href=`https://www.google.com/maps/dir/?api=1&destination=${point[0]},${point[1]}`;
        root.append(label,document.createElement('br'),link)
        if(deletePin) {const button=document.createElement('button');button.textContent='حذف';button.onclick=deletePin;root.append(document.createElement('br'),button)}
        return root
    }
    function stopWatch() { if (watching!=null) navigator.geolocation.clearWatch(watching); watching=null }
    function startWatch() {
        if (!navigator.geolocation || watching!=null || !until) return
        watching=navigator.geolocation.watchPosition(async ({coords})=>{
            updateMine(coords)
            if (!until || Date.now()>Date.parse(until) || Date.now()-lastUpdate<10000) return
            lastUpdate=Date.now()
            const {error}=await supabase.rpc('yey_update_location',{share_expires_at:until,latitude:coords.latitude,longitude:coords.longitude})
            if (error && navigator.onLine) toast('به‌روزرسانی موقعیت انجام نشد.','warning')
        },()=>{}, {enableHighAccuracy:true,maximumAge:5000,timeout:15000})
    }
    async function refreshShares() {
        if (!map || document.hidden) return
        const request=++lastRefresh
        const {data,error}=await supabase.from('live_locations').select('user_id,recipient_id,lat,lng,expires_at')
        if (request!==lastRefresh) return
        if (error) return
        const visible=new Set()
        for (const row of data || []) {
            if (Date.parse(row.expires_at)<=Date.now()) continue
            if (row.user_id===user.id) {
                if (!sharingPending && until!==row.expires_at) {stopWatch();until=row.expires_at;startWatch()}
                continue
            }
            if (row.recipient_id!==user.id) continue
            const name=profiles.find(p=>p.id===row.user_id)?.name || 'عضو Yey';visible.add(row.user_id)
            const point=markerPosition(row)
            const existing=markers.get(row.user_id)
            if (existing) {existing.setIcon(personIcon(row.user_id,name));existing.setLatLng(point);existing.setPopupContent(popup(name,point))}
            else markers.set(row.user_id,L.marker(point,{icon:personIcon(row.user_id,name)}).bindPopup(popup(name,point)).addTo(map))
            markers.get(row.user_id).shareExpires=row.expires_at
        }
        if(!sharingPending && until && !(data || []).some(row=>row.user_id===user.id && Date.parse(row.expires_at)>Date.now())){until=null;stopWatch()}
        for (const [id,marker] of markers) if (!visible.has(id)) {marker.remove();markers.delete(id)}
        repaint()
    }
    function chooseShare() {
        return new Promise(resolve=>{
            const dialog=document.createElement('dialog');dialog.className='yey-dialog';dialog.innerHTML=`<form method="dialog"><h2>اشتراک موقعیت زنده</h2><p>فقط گیرندهٔ انتخاب‌شده موقعیت رو می‌بینه.</p><label>گیرنده <select name="target" required><option value="">انتخاب عضو</option></select></label><label>مدت <select name="minutes"><option value="15">۱۵ دقیقه</option><option value="60">۱ ساعت</option><option value="240">۴ ساعت</option></select></label><div class="dialog-actions"><button value="cancel" formnovalidate>انصراف</button><button value="share">شروع اشتراک</button></div></form>`;
            const select=dialog.querySelector('[name=target]');for (const p of profiles) if(p.id!==user.id) select.add(new Option(p.name,p.id))
            dialog.onclose=()=>{const result=dialog.returnValue==='share'?{target:select.value,minutes:Number(dialog.querySelector('[name=minutes]').value)}:null;dialog.remove();resolve(result)}
            document.body.append(dialog);dialog.showModal()
        })
    }
    shareBtn.addEventListener('click',async()=>{
        if(sharingPending)return
        sharingPending=true;repaint()
        try {
            if(until && Date.parse(until)>Date.now()){
                stopWatch();++lastRefresh
                const {error}=await supabase.rpc('yey_stop_location');if(error)throw error
                until=null;toast('اشتراک متوقف شد.')
            } else {
                const target=await chooseShare();if(!target)return
                const {coords}=await position();updateMine(coords,true)
                const {data,error}=await supabase.rpc('yey_start_location',{...target,latitude:coords.latitude,longitude:coords.longitude});if(error||!data)throw error||new Error('no expiry')
                until=data;startWatch();toast('موقعیت فقط برای گیرندهٔ انتخاب‌شده به اشتراک گذاشته شد.','success')
            }
        }catch {toast(until?'توقف در سرور تأیید نشد؛ اشتراک در زمان تعیین‌شده منقضی می‌شه.':'اشتراک موقعیت شروع نشد. دسترسی موقعیت و اینترنت رو بررسی کن.','error')}
        finally {sharingPending=false;repaint()}
    })
    function renderPin(pin) {
        if (pins.has(pin.id)) return
        const point=[pin.latitude,pin.longitude]
        const remove=pin.user_id===user.id ? async()=>{
            if(!await window.showConfirm('این پین حذف بشه؟','حذف پین')) return
            const {error}=await supabase.from('pins').delete().eq('id',pin.id)
            if(error){toast('حذف پین انجام نشد.','error');return}
            pins.get(pin.id)?.remove();pins.delete(pin.id)
        }:null
        pins.set(pin.id,L.marker(point,{icon:pinIcon()}).bindPopup(popup(pin.name,point,remove)).addTo(map))
    }
    pinBtn.onclick=async()=>{
        if(!map)return
        const name=(await window.showPrompt('نام مکان؟',''))?.trim();if(!name)return
        toast('محل پین رو روی نقشه انتخاب کن.')
        map.once('click',async({latlng})=>{
            const {data,error}=await supabase.from('pins').insert({name,latitude:latlng.lat,longitude:latlng.lng,user_id:user.id,user_name:user.name}).select().single()
            if(error){toast('ذخیرهٔ پین انجام نشد.','error');return}
            renderPin(data)
        })
    }
    window.getMap=()=>{
        if(!map && globalThis.L){
            map=L.map(el).setView([35.7,51.4],11)
            L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:19,attribution:'© OpenStreetMap contributors'}).addTo(map)
            const Locate=L.Control.extend({onAdd(){const button=L.DomUtil.create('button','my-location-btn');button.textContent='◎';button.setAttribute('aria-label','موقعیت من');L.DomEvent.disableClickPropagation(button);button.onclick=async()=>{try{updateMine((await position()).coords,true)}catch{toast('موقعیت در دسترس نیست.','error')}};return button}})
            map.addControl(new Locate({position:'topright'}))
            supabase.from('pins').select('*').then(({data})=>(data||[]).forEach(renderPin))
            refreshShares();refreshTimer=setInterval(()=>{
                if(until && Date.parse(until)<=Date.now()){until=null;stopWatch()}
                for(const [id,m] of markers)if(Date.parse(m.shareExpires)<=Date.now()){m.remove();markers.delete(id)}
                repaint(); if(document.getElementById('tab-map')?.classList.contains('active'))refreshShares()
            },5000)
        }
        refreshShares();return map
    }
    window.addEventListener('pagehide',e=>{stopWatch();if(!e.persisted)clearInterval(refreshTimer)})
    window.addEventListener('pageshow',()=>{if(until)startWatch();refreshShares()})
}
