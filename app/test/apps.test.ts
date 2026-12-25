import { describe, expect, it } from 'vitest'
import { infoBundleId, infoBundlePath, infoPid } from '../src/main/apps'

// Output copied from `lsappinfo info -only pid -only bundleid <asn>` and `-only bundlepath`.
const oldShape = '"pid"=69452\n"CFBundleIdentifier"="com.google.Chrome"\n'
const oldPath = '"LSBundlePath"="/Applications/Google Chrome.app"\n'
// macOS 27.2 (m1-max-1, 2026-12-25).
const newShape = `[ NULL ]  ASN:0x0-0xf43f43: (in front) 
    bundleID="com.google.Chrome"
    bundle path=[ NULL ] 
    executable path=[ NULL ] 
    pid = 61224 !cgsConnection !signalled type=[ NULL ]  flavor=[ NULL ]  Version=[ NULL ]  Arch=!!none 
`
const newPath = `[ NULL ]  ASN:0x0-0xf43f43: (in front) 
    bundleID=[ NULL ] 
    bundle path="/Applications/Google Chrome.app"
    executable path=[ NULL ] 
`

describe('lsappinfo info output', () => {
  it('reads the shape before macOS 27.2', () => {
    expect(infoPid(oldShape)).toBe(69452)
    expect(infoBundleId(oldShape)).toBe('com.google.Chrome')
    expect(infoBundlePath(oldPath)).toBe('/Applications/Google Chrome.app')
  })

  it('reads the macOS 27.2 shape', () => {
    expect(infoPid(newShape)).toBe(61224)
    expect(infoBundleId(newShape)).toBe('com.google.Chrome')
    expect(infoBundlePath(newPath)).toBe('/Applications/Google Chrome.app')
  })

  it('gives null for missing values', () => {
    expect(infoPid(newPath)).toBeNull()
    expect(infoBundleId(newPath)).toBeNull()
    expect(infoBundlePath(newShape)).toBeNull()
    expect(infoPid('')).toBeNull()
  })
})
