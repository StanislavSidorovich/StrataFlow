// "Show value classes" (Simulate → Times and costs): draw VA / BVA / NVA on the corner of every task. Off by default.
import { create } from 'zustand'

export const useValueTags = create<{ on: boolean }>()(() => ({ on: false }))
