import { z } from 'zod'
import { GetDefaultResumeData } from './utils/empty.js'

export const sections = {
  personalInfo: '个人信息',
  advantages: '个人简介',
  workExperiences: '工作经历',
  projects: '项目经历',
  education: '教育背景',
  tags: '专业技能',
  honors: '荣誉证书',
  careerObjective: '求职目标',
  reusableCapabilities: '核心能力',
  custom: '自定义模块',
}
export const fields = {
  personalInfo: {
    name: '姓名',
    title: '求职岗位',
    phone: '手机',
    email: '邮箱',
    targetCity: '所在城市',
    age: '年龄',
    blog: '个人主页',
    github: 'GitHub',
  },
  workExperiences: {
    company: '公司名称',
    position: '职位',
    period: '任职时间',
    achievements: '工作成果',
    responsibilities: '岗位职责',
    companyType: '公司类型',
    promotionPath: '晋升路径',
    reportTo: '汇报对象',
    subordinates: '团队人数',
  },
  projects: { name: '项目名称', role: '担任角色', period: '项目时间', description: '项目描述' },
  education: {
    school: '学校名称',
    degree: '学历',
    major: '专业',
    period: '就读时间',
    level: '学校级别',
    achievements: '在校成就',
  },
  custom: { name: '模块名称', body: '内容' },
}
export const multiple = ['workExperiences', 'projects', 'custom']
export const mainFields = {
  workExperiences: 'achievements',
  projects: 'description',
  custom: 'body',
  education: 'achievements',
}
const text = z.union([z.string(), z.number()]).transform(String).default('')
const lines = z.array(text).default([])
const members = (key) =>
  z.object(
    Object.fromEntries(
      Object.keys(fields[key]).map((k) => [
        k,
        ['achievements', 'responsibilities', 'description'].includes(k) ? lines : text,
      ]),
    ),
  )
const year = z.coerce.number().nullable().default(null)
const dataSchema = z.object({
  personalInfo: members('personalInfo').extend({
    works: z.array(z.object({ name: text, url: text })).default([]),
  }),
  advantages: lines,
  tags: lines,
  honors: lines,
  reusableCapabilities: lines,
  careerObjective: text,
  workExperiences: z.array(members('workExperiences')).default([]),
  projects: z.array(members('projects')).default([]),
  custom: z.array(members('custom')).default([]),
  education: members('education')
    .extend({ duration: year, startYear: year, startMonth: year, endYear: year, endMonth: year })
    .prefault({}),
  sectionOrder: z.array(z.enum(Object.keys(sections))).default([]),
})
const styleSchema = z.object({
  color: z.string().regex(/^#[a-f\d]{6}$/i),
  theme: z.enum(['modern', 'minimal', 'editorial']),
  size: z.number().min(12).max(19),
  spacing: z.number().min(1.2).max(2),
  margin: z.number().min(32).max(80),
  brand: text,
  photo: z
    .string()
    .regex(/^(data:image\/jpeg;base64,[a-zA-Z0-9+/=]+)?$/)
    .max(250000),
  hidden: z.array(z.enum(Object.keys(sections))),
  anonymous: z.boolean(),
})
export const defaultStyle = styleSchema.parse({
  color: '#4f51b5',
  theme: 'modern',
  size: 16,
  spacing: 1.6,
  margin: 54,
  brand: '',
  photo: '',
  hidden: [],
  anonymous: false,
})
const recordSchema = z.object({
  name: text,
  data: dataSchema,
  style: styleSchema.default(defaultStyle),
  jd: text,
  stage: z.enum(['草稿', '待审阅', '需修改', '已定稿', '已投递']).default('草稿'),
  note: text,
})
export function normalize(raw) {
  const doc = recordSchema.parse(raw)
  const data = doc.data
  data.sectionOrder = [...new Set([...data.sectionOrder, ...Object.keys(sections)])].filter(
    (k) => k !== 'personalInfo',
  )
  const edu = data.education
  if (!edu.period && edu.startYear)
    edu.period =
      [edu.startYear, edu.startMonth].filter(Boolean).join('.') +
      ' — ' +
      (edu.endYear ? [edu.endYear, edu.endMonth].filter(Boolean).join('.') : '至今')
  return doc
}
export function createDoc(raw = {}) {
  const data = raw.data ?? { ...GetDefaultResumeData(), sectionOrder: [] }
  const doc = normalize({ ...raw, data })
  return {
    ...doc,
    id: crypto.randomUUID(),
    name: doc.name || data.personalInfo?.title || '未命名简历',
    updated: Date.now(),
    versions: [],
  }
}
export const sample = () =>
  createDoc({
    name: '产品设计师 · 示例简历',
    data: {
      personalInfo: {
        name: '林知夏',
        title: '高级产品设计师',
        phone: '138 0000 2026',
        email: 'zhixia@example.com',
        targetCity: '上海',
        blog: 'zhixia.design',
      },
      advantages: [
        '5 年 B 端与 AI 产品设计经验，参与企业协作与数据分析产品从 0 到 1 的设计。擅长通过用户研究和数据分析发现问题，将复杂业务转化为清晰、高效的产品体验。',
      ],
      workExperiences: [
        {
          company: '云序科技',
          position: '高级产品设计师',
          period: '2023.06 — 至今',
          achievements: [
            '主导智能协作工作台改版，访谈 32 位企业用户，重构核心操作路径，任务完成率从 68% 提升至 91%。',
            '搭建跨端设计系统，沉淀 86 个基础组件与 12 套业务模式，推动 4 条产品线落地，设计交付周期缩短 30%。',
            '负责 AI 助手的对话体验设计，优化新用户引导与结果反馈。',
          ],
        },
        {
          company: '拾光互联',
          position: '产品设计师',
          period: '2020.07 — 2023.05',
          achievements: [
            '负责数据分析平台的可视化设计，梳理 20 余种业务场景，降低非技术用户的报表配置门槛。',
            '与产品、研发共同开展 8 轮可用性测试，关键流程平均用时减少 26%。',
          ],
        },
      ],
      projects: [
        {
          name: 'Flow 智能知识库',
          role: '设计负责人',
          period: '2024.03 — 2024.11',
          description: [
            '设计从资料导入到知识问答的完整链路，为 120 家试点团队提供可追溯的答案引用与协同编辑体验。',
          ],
        },
      ],
      education: { school: '江南大学', degree: '本科', major: '视觉传达设计', period: '2016.09 — 2020.06' },
      tags: ['产品设计', '用户研究', '交互原型', '设计系统', '数据可视化', 'Figma', 'Framer'],
    },
  })
export function itemFor(doc, key, index = 0) {
  return multiple.includes(key) ? doc.data[key][index] : doc.data[key]
}
export function asText(value) {
  return Array.isArray(value) ? value.join('\n') : value || ''
}
export function readPart(doc, key, index = 0) {
  const item = itemFor(doc, key, index)
  if (key === 'personalInfo') return doc.data.personalInfo.title
  return asText(mainFields[key] ? item?.[mainFields[key]] : item)
}
export function setPart(doc, key, index, text) {
  const value = key === 'personalInfo' ? 'title' : mainFields[key]
  if (multiple.includes(key) && !itemFor(doc, key, index)) doc.data[key].push({})
  const owner = value ? itemFor(doc, key, index) : doc.data
  const prop = value || key
  owner[prop] = ['title', 'careerObjective', 'body'].includes(prop) ? text : text.split('\n')
}
export function hasContent(data, key) {
  if (key === 'education')
    return !!(
      data.education.school ||
      data.education.major ||
      data.education.degree ||
      data.education.period ||
      data.education.achievements.some(Boolean)
    )
  return Array.isArray(data[key]) ? data[key].some(Boolean) : Boolean(data[key])
}
export function plain(doc) {
  const d = doc.data
  return [
    d.personalInfo.title,
    ...d.sectionOrder
      .filter((k) => !doc.style.hidden.includes(k))
      .flatMap((k) => {
        if (k === 'education')
          return [d.education.school, d.education.major, d.education.degree, ...d.education.achievements]
        if (multiple.includes(k)) return d[k].flatMap((row) => Object.values(row).flat())
        return d[k]
      }),
  ]
    .filter(Boolean)
    .join('\n')
}
export function checks(doc) {
  const d = doc.data
  const items = []
  const add = (key, title, tip, index = 0) => items.push({ key, title, tip, index })
  if (!d.personalInfo.name.trim() || !d.personalInfo.title.trim())
    add('personalInfo', '补齐姓名和求职岗位', '让招聘方一眼看清你的目标。')
  if (!d.personalInfo.email.trim() && !d.personalInfo.phone.trim())
    add('personalInfo', '留下联系方式', '手机或邮箱至少填写一项。')
  if (d.personalInfo.email && !/^\S+@\S+\.\S+$/.test(d.personalInfo.email))
    add('personalInfo', '检查邮箱格式', '邮箱可能无法接收面试邀请。')
  if (!d.advantages.join('').trim())
    add('advantages', '写一段个人简介', '用两三句话说明经验、方向和代表成果。')
  if (!d.workExperiences.length && !d.projects.length)
    add('workExperiences', '添加一段实践经历', '实习、正式工作或个人项目均可。')
  d.workExperiences.forEach((w, i) => {
    if (!w.company || !w.position || !w.period)
      add('workExperiences', '补充任职信息', '公司、职位和时间都应该清晰可见。', i)
    const line = w.achievements.find((t) => t.trim() && !/\d/.test(t))
    if (line || !w.achievements.some(Boolean))
      add(
        'workExperiences',
        '让工作成果更具体',
        line ? '「' + line + '」可以补充实际影响或验证方式。' : '补充一个你亲自解决的问题和结果。',
        i,
      )
  })
  if (!d.tags.some(Boolean)) add('tags', '补充专业技能', '加入你能通过真实项目证明的能力。')
  return items
}
export function keywords(doc) {
  const dict = [
    '产品设计',
    '交互设计',
    '用户调研',
    '用户研究',
    '可用性测试',
    '设计系统',
    '数据分析',
    '数据可视化',
    '跨团队协作',
    '项目管理',
    '团队管理',
    '机器学习',
    '自然语言处理',
    '大模型',
    '深度学习',
    '增长',
    '运营',
    '原型',
    '需求分析',
    '分布式',
    '高并发',
    '微服务',
    '前端',
    '后端',
    '全栈',
    '数据治理',
    '产品规划',
    '商业化',
    '沟通能力',
    '英语',
    '客户关系',
    '市场营销',
    '销售',
    '供应链',
    '财务分析',
    '招聘',
    '品牌设计',
    '移动端',
    '组件库',
    '信息架构',
    '用户体验',
    '数据驱动',
  ]
  const terms = [
    ...new Set([
      ...dict.filter((t) => doc.jd.includes(t)),
      ...(doc.jd.match(/[A-Za-z][a-zA-Z0-9+#.-]{1,32}/g) || []),
      ...doc.jd
        .split(/[，、,\n；;\s]/)
        .map((term) => term.replace(/^(熟悉|掌握|精通|具备|结合|熟练|擅长|负责|有)/, ''))
        .filter(
          (term) =>
            /^[\u4e00-\u9fa5]{2,7}$/.test(term) &&
            !/^(要求|以上|熟练|年经验|年以上|工作经验|年工作经验|优先|加分项|岗位职责|职位描述|岗位要求)$/.test(
              term,
            ),
        ),
    ]),
  ]
  const content = plain(doc).toLowerCase()
  return terms.slice(0, 36).map((name) => ({ name, hit: content.includes(name.toLowerCase()) }))
}
