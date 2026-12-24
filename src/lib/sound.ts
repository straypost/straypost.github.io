import { useSyncExternalStore } from 'react'

let on = localStorage.getItem('pm:sound') !== 'off'
const listeners = new Set<() => void>()
export const sound = {
  toggle() {
    on = !on
    localStorage.setItem('pm:sound', on ? 'on' : 'off')
    listeners.forEach((fn) => fn())
    if (on) thump()
  },
}
export const useSound = () =>
  useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn) }, () => on)

let ctx: AudioContext | undefined
/** A rubber stamp hitting a desk: a low knock with a short papery slap on top. */
export function thump() {
  if (!on || !('AudioContext' in window)) return
  ctx ??= new AudioContext()
  void ctx.resume()
  const t = ctx.currentTime
  const knock = ctx.createOscillator()
  const knockGain = ctx.createGain()
  knock.frequency.setValueAtTime(150, t)
  knock.frequency.exponentialRampToValueAtTime(48, t + 0.12)
  knockGain.gain.setValueAtTime(0.5, t)
  knockGain.gain.exponentialRampToValueAtTime(0.001, t + 0.22)
  knock.connect(knockGain).connect(ctx.destination)
  knock.start(t)
  knock.stop(t + 0.24)

  const slap = ctx.createBufferSource()
  const buffer = ctx.createBuffer(1, ctx.sampleRate * 0.06, ctx.sampleRate)
  const data = buffer.getChannelData(0)
  for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length) ** 3
  slap.buffer = buffer
  const filter = ctx.createBiquadFilter()
  filter.type = 'lowpass'
  filter.frequency.value = 1800
  const slapGain = ctx.createGain()
  slapGain.gain.value = 0.35
  slap.connect(filter).connect(slapGain).connect(ctx.destination)
  slap.start(t)
}
