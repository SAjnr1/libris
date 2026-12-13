import crypto from 'crypto'

export default function handler(req, res) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' })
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
  const folder = 'libris-covers'

  const paramsToSign = `folder=${folder}&timestamp=${timestamp}${apiSecret}`
  const signature = crypto.createHash('sha1').update(paramsToSign).digest('hex')

  res.status(200).json({
    signature,
    timestamp,
    apiKey,
    cloudName,
    folder,
  })
}
