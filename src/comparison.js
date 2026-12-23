import { z } from 'zod'

const text = z.string().trim().min(1).max(600)
const candidate = z.object({
  summary: text,
  skills: z.array(text).min(3).max(6),
  company: text,
  position: text,
  period: text,
  achievements: z.array(text).min(2).max(3),
  project: text,
  contribution: text,
  education: text,
  verdict: text,
  question: text,
})
export const comparison = z.object({
  role: text,
  criteria: z
    .array(z.object({ requirement: text, priority: z.enum(['岗位要求', '加分项', '推断']), evidence: text }))
    .length(3),
  candidates: z.array(candidate).length(3),
})
