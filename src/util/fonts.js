import sciteIcons from '../../extension/fonts/scite-icons/scite-icons.woff2'
import plexRegular from '../../extension/fonts/ibm-plex-sans/IBMPlexSans-Regular.woff2'
import plexMedium from '../../extension/fonts/ibm-plex-sans/IBMPlexSans-Medium.woff2'
import plexSemiBold from '../../extension/fonts/ibm-plex-sans/IBMPlexSans-SemiBold.woff2'

// The woff2 files are inlined into the bundle as base64 (see config/webpack.common.js).
const FONTS = [
  { family: 'scite-icons', source: sciteIcons, descriptors: { weight: 'normal', style: 'normal' } },
  { family: 'IBM Plex Sans', source: plexRegular, descriptors: { weight: '400', style: 'normal' } },
  { family: 'IBM Plex Sans', source: plexMedium, descriptors: { weight: '500', style: 'normal' } },
  { family: 'IBM Plex Sans', source: plexSemiBold, descriptors: { weight: '600', style: 'normal' } }
]

const injectedDocuments = new WeakSet()

/**
 * base64ToArrayBuffer decodes a base64 string into an ArrayBuffer.
 *
 * @param {string} base64
 * @returns {ArrayBuffer}
 */
export function base64ToArrayBuffer (base64) {
  const binary = window.atob(base64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes.buffer
}

/**
 * injectFontFaces registers the extension's fonts with the page's FontFaceSet.
 *
 * The fonts are built from bundled bytes, never from an extension URL. In Firefox a
 * moz-extension:// URL carries the per-install UUID, so writing one into the page (an
 * @font-face rule in a <style>, an <img src>) gives every site a stable tracking ID.
 * Binary FontFace sources are also not fetched, so the host page's font-src CSP doesn't apply.
 *
 * @param {Document} doc - document to register the fonts with (defaults to the page document)
 */
export function injectFontFaces (doc = document) {
  if (injectedDocuments.has(doc) || !doc.fonts || typeof window.FontFace !== 'function') {
    return
  }
  injectedDocuments.add(doc)

  for (const font of FONTS) {
    try {
      doc.fonts.add(new window.FontFace(font.family, base64ToArrayBuffer(font.source), font.descriptors))
    } catch (e) {
      console.warn(`Scite extension: could not load font ${font.family}`, e)
    }
  }
}
