import crypto from 'crypto'

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' })
    return
  }

  const { publicId } = req.body || {}
  if (!publicId) {
    res.status(400).json({ error: 'publicId is required.' })
    return
  }

  const apiSecret = process.env.CLOUDINARY_API_SECRET
  const apiKey = process.env.CLOUDINARY_API_KEY
  const cloudName = process.env.CLOUDINARY_CLOUD_NAME

  if (!apiSecret || !apiKey || !cloudName) {
    res.status(500).json({ error: 'Cloudinary environment variables are not configured.' })
    return
  }

  const timestamp = Math.round(Date.now() / 1000)
  const paramsToSign = `public_id=${publicId}&timestamp=${timestamp}${apiSecret}`
  const signature = crypto.createHash('sha1').update(paramsToSign).digest('hex')

  try {
    const response = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/image/destroy`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          public_id: publicId,
          timestamp: String(timestamp),
          api_key: apiKey,
          signature,
        }),
      },
    )
    const data = await response.json()
    if (data.result !== 'ok' && data.result !== 'not found') {
      throw new Error(data.result || 'Cloudinary delete failed.')
    }
    res.status(200).json({ success: true, result: data.result })
  } catch (error) {
    res.status(500).json({ error: error.message || 'Delete failed.' })
  }
}
