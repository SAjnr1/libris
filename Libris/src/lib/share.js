// Encodes a novel into a URL-safe link so anyone can import it without a server.

const base64url = {
  encode(bytes) {
    let binary = ''
    const chunk = 0x8000
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(...bytes.subarray(i, i + chunk))
    }
    return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
  },
  decode(value) {
    const normalized = value.replace(/-/g, '+').replace(/_/g, '/')
    const padded = normalized + '='.repeat((4 - (normalized.length % 4)) % 4)
    const binary = atob(padded)
    const bytes = new Uint8Array(binary.length)
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
    return bytes
  },
}

export const MAX_SHARE_LENGTH = 90000

export async function encodeNovel(novel) {
  const payload = {
    title: novel.title,
    author: novel.author,
    description: novel.description,
    category: novel.category,
    text: novel.text,
  }
  const bytes = new TextEncoder().encode(JSON.stringify(payload))

  if (typeof CompressionStream === 'undefined') {
    return `raw.${base64url.encode(bytes)}`
  }

  const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('gzip'))
  const compressed = new Uint8Array(await new Response(stream).arrayBuffer())
  return `gz.${base64url.encode(compressed)}`
}

export async function decodeNovel(payload) {
  const separator = payload.indexOf('.')
  if (separator < 0) throw new Error('Unknown share format')

  const kind = payload.slice(0, separator)
  const bytes = base64url.decode(payload.slice(separator + 1))

  let json
  if (kind === 'gz') {
    if (typeof DecompressionStream === 'undefined') throw new Error('Unsupported browser')
    const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
    json = new TextDecoder().decode(await new Response(stream).arrayBuffer())
  } else if (kind === 'raw') {
    json = new TextDecoder().decode(bytes)
  } else {
    throw new Error('Unknown share format')
  }

  const parsed = JSON.parse(json)
  if (!parsed || typeof parsed.text !== 'string' || !parsed.text.trim()) {
    throw new Error('Shared novel has no text')
  }
  return parsed
}
