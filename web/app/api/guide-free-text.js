// 추천받기 '기타: 직접 적기' — 공개 사이트(Vercel)용 함수. 주소: /api/guide-free-text
// GET  → { enabled, maxChars }  (Vercel 환경 변수 ANTHROPIC_API_KEY가 있을 때만 enabled=true, 화면이 칸을 보여 줌)
// POST { text } → { period, fields, token, situations, understood, offTopic }  (질문 네 개의 답. 도구는 화면의 추천 엔진이 고름)
// 요금 안전장치: 300자, 한 번에 답 1024토큰까지, 25초에서 끊고 다시 시도 안 함, IP마다 10분에 10번.
// 진짜 상한은 Claude 콘솔에서 이 키에 건 한 달 지출 한도($10, 12/4 형원). 한도에 닿으면 API가 거절 → 503 안내
import Anthropic from '@anthropic-ai/sdk'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { CATEGORIES, parseRules, situationOptions } from '../src/rules.js'
import { MAX_CHARS, buildSystem, readingSchema, cleanReading, takeSlot } from './_freetext.js'

const MODEL = process.env.AI_GUIDE_MODEL || 'claude-haiku-5-5'
let sits = null
// Vercel에서는 프로젝트(web/app) 폴더가 현재 폴더. CSV는 vercel.json includeFiles로 같이 올라간다
const options = () => sits || (sits = situationOptions(parseRules(
  readFileSync(join(process.cwd(), 'src/data/situation_rules.csv'), 'utf8'))))
let client = null

export default async function handler(req, res) {
  const key = process.env.ANTHROPIC_API_KEY
  if (req.method === 'GET') return res.status(200).json({ enabled: Boolean(key), maxChars: MAX_CHARS })
  if (req.method !== 'POST') return res.status(405).json({ message: '쓸 수 없는 요청이에요' })

  const text = typeof req.body?.text === 'string' ? req.body.text.trim() : ''
  if (!text) return res.status(400).json({ message: '하려는 일을 적어 주세요' })
  if (text.length > MAX_CHARS) return res.status(400).json({ message: `${MAX_CHARS}자 안으로 적어 주세요(지금 ${text.length}자)` })
  if (!key) return res.status(503).json({ message: '지금은 AI가 꺼져 있어요. 아래 질문에 버튼으로 답해 주세요' })
  const ip = String(req.headers['x-forwarded-for'] || '').split(',')[0].trim() || 'unknown'
  if (!takeSlot(ip)) return res.status(429).json({ message: '잠깐 많이 썼어요. 10분 뒤에 다시 하거나 아래 질문에 버튼으로 답해 주세요' })

  try {
    if (!client) client = new Anthropic({ apiKey: key, timeout: 25_000, maxRetries: 0 })
    const sitList = options()
    const msg = await client.messages.create({
      model: MODEL,
      max_tokens: 1024,
      system: buildSystem(CATEGORIES, sitList),
      messages: [{ role: 'user', content: `<글>\n${text}\n</글>` }],
      output_config: { format: { type: 'json_schema', schema: readingSchema(CATEGORIES, sitList) } },
    })
    const block = msg.content.find(b => b.type === 'text')
    const reading = block ? JSON.parse(block.text) : null
    return res.status(200).json(cleanReading(reading, CATEGORIES, sitList))
  } catch (e) {
    // 원문 오류는 Vercel 기록에만 남기고 화면에는 쉬운 안내만(키는 오류 글에 들어가지 않음)
    console.warn('직접 적기 AI 호출 실패', e?.constructor?.name, e?.status, e?.message)
    return res.status(503).json({ message: 'AI가 답하지 못했어요. 잠시 뒤 다시 하거나 아래 질문에 버튼으로 답해 주세요' })
  }
}
