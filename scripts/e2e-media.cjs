// Headless end-to-end check of the media conversion pipeline against the
// production build (vite preview). Generates a small WAV, uploads it to
// /wav-to-mp3, and reports the real browser console output.
const puppeteer = require('puppeteer-core')
const fs = require('fs')
const path = require('path')

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
const BASE = process.argv[2] || 'http://localhost:4173'

function makeWav() {
  const sr = 8000
  const n = sr * 2 // 2 seconds
  const buf = Buffer.alloc(44 + n * 2)
  buf.write('RIFF', 0)
  buf.writeUInt32LE(36 + n * 2, 4)
  buf.write('WAVE', 8)
  buf.write('fmt ', 12)
  buf.writeUInt32LE(16, 16)
  buf.writeUInt16LE(1, 20)
  buf.writeUInt16LE(1, 22)
  buf.writeUInt32LE(sr, 24)
  buf.writeUInt32LE(sr * 2, 28)
  buf.writeUInt16LE(2, 32)
  buf.writeUInt16LE(16, 34)
  buf.write('data', 36)
  buf.writeUInt32LE(n * 2, 40)
  for (let i = 0; i < n; i++) {
    buf.writeInt16LE(Math.round(8000 * Math.sin((2 * Math.PI * 440 * i) / sr)), 44 + i * 2)
  }
  return buf
}

;(async () => {
  const wavPath = path.join(__dirname, 'test-tone.wav')
  fs.writeFileSync(wavPath, makeWav())

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage'],
  })
  try {
    const page = await browser.newPage()
    if (process.env.MOBILE) {
      await page.setUserAgent(
        'Mozilla/5.0 (Linux; Android 13; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Mobile Safari/537.36'
      )
      await page.setViewport({ width: 412, height: 915, isMobile: true })
    }
    page.on('console', (m) => console.log(`[console.${m.type()}]`, m.text()))
    page.on('pageerror', (e) => console.log('[pageerror]', e.message))
    page.on('requestfailed', (r) =>
      console.log('[requestfailed]', r.url().slice(0, 120), r.failure()?.errorText)
    )

    await page.goto(`${BASE}/wav-to-mp3`, { waitUntil: 'networkidle2', timeout: 60000 })
    console.log('crossOriginIsolated:', await page.evaluate(() => window.crossOriginIsolated))

    const input = await page.$('input[type=file]')
    await input.uploadFile(wavPath)
    console.log('file uploaded, waiting for conversion...')

    await page.waitForFunction(
      () =>
        document.body.innerText.includes('Download MP3') ||
        document.body.innerText.includes('Conversion failed'),
      { timeout: 180000 }
    )
    const ok = await page.evaluate(() => document.body.innerText.includes('Download MP3'))
    console.log(ok ? '=== RESULT: SUCCESS ===' : '=== RESULT: CONVERSION FAILED ===')
  } finally {
    await browser.close()
    fs.unlinkSync(wavPath)
  }
})().catch((e) => {
  console.error('E2E script error:', e)
  process.exit(1)
})
