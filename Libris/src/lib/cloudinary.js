// Signed Cloudinary upload via the /api/cloudinary-signature serverless function.
export async function uploadCoverImage(file) {
  let signatureData
  try {
    const response = await fetch('/api/cloudinary-signature', { method: 'POST' })
    if (!response.ok) {
      throw new Error('Could not get an upload signature.')
    }
    signatureData = await response.json()
  } catch (error) {
    throw new Error(error?.message || 'Could not get an upload signature.')
  }

  const { signature, timestamp, apiKey, cloudName, folder } = signatureData

  const formData = new FormData()
  formData.append('file', file)
  formData.append('api_key', apiKey)
  formData.append('timestamp', String(timestamp))
  formData.append('signature', signature)
  formData.append('folder', folder)

  let response
  try {
    response = await fetch(
      `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
      { method: 'POST', body: formData },
    )
  } catch {
    throw new Error('Cover upload failed — check your connection and try again.')
  }

  let data = null
  try {
    data = await response.json()
  } catch {
    data = null
  }

  if (!response.ok) {
    throw new Error(data?.error?.message || 'Cover upload failed. Try a different image.')
  }
  if (!data?.secure_url || !data?.public_id) {
    throw new Error('Cover upload failed — no image URL returned.')
  }
  return { secureUrl: data.secure_url, publicId: data.public_id }
}

export async function deleteCoverImage(publicId) {
  if (!publicId) return
  try {
    const response = await fetch('/api/cloudinary-delete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ publicId }),
    })
    if (!response.ok) {
      const data = await response.json().catch(() => null)
      throw new Error(data?.error || 'Cover delete failed.')
    }
  } catch (error) {
    console.warn('Could not delete cover image:', error?.message || error)
  }
}
