const SUPABASE_URL = 'https://hpdqicuichphagrzgqlm.supabase.co'
// A browser publishable key is public; database and storage access are checked by RLS.
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_WTWyDQ8LP-W8xcu3EUMSXQ_uwm6tQ7Q'

export const supabase = window.supabase.createClient(SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)

export function mediaRef(bucket, path) { return `${bucket}/${path}` }

const signed = new Map()
export async function mediaUrl(ref, expectedBucket) {
    if (typeof ref !== 'string' || !ref.startsWith(`${expectedBucket}/`)) return ''
    const item = signed.get(ref)
    if (item && item.until > Date.now()) return item.url
    const { data, error } = await supabase.storage.from(expectedBucket).createSignedUrl(ref.slice(expectedBucket.length + 1), 900)
    if (error || !data?.signedUrl) return ''
    signed.set(ref, { url: data.signedUrl, until: Date.now() + 840000 })
    return data.signedUrl
}
