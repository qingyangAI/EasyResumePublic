import ExcelJS from 'exceljs'
import { GetDefaultResumeData } from './empty.js'

export async function ExportResumeExcel(data) {
  const workbook = new ExcelJS.Workbook()
  const personalInfoSheet = [
    ['字段', '值'],
    ['姓名', data.personalInfo?.name || ''],
    ['职位', data.personalInfo?.title || ''],
    ['电话', data.personalInfo?.phone || ''],
    ['邮箱', data.personalInfo?.email || ''],
    ['年龄', data.personalInfo?.age || ''],
    ['博客', data.personalInfo?.blog || ''],
    ['GitHub', data.personalInfo?.github || ''],
    ['目标城市', data.personalInfo?.targetCity || ''],
  ]

  const worksSheet = [['作品名称', '作品链接']]
  if (data.personalInfo?.works) {
    data.personalInfo.works.forEach((work) => {
      worksSheet.push([work.name || '', work.url || ''])
    })
  }
  if (worksSheet.length === 1) worksSheet.push(['', ''])

  const tagsSheet = [['专业标签（每行一个）']]
  if (data.tags && data.tags.length > 0) {
    data.tags.forEach((tag) => tagsSheet.push([tag]))
  } else {
    tagsSheet.push([''])
  }

  const reusableCapabilitiesSheet = [['可复用能力（每行一个）']]
  if (data.reusableCapabilities && data.reusableCapabilities.length > 0) {
    data.reusableCapabilities.forEach((cap) => reusableCapabilitiesSheet.push([cap]))
  } else {
    reusableCapabilitiesSheet.push([''])
  }

  const careerObjectiveSheet = [['求职目标（一句话）']]
  if (data.careerObjective && data.careerObjective.trim()) {
    careerObjectiveSheet.push([data.careerObjective])
  } else {
    careerObjectiveSheet.push([''])
  }

  const advantagesSheet = [['个人优势（每行一个）']]
  if (data.advantages && data.advantages.length > 0) {
    data.advantages.forEach((adv) => advantagesSheet.push([adv]))
  } else {
    advantagesSheet.push([''])
  }

  const honorsSheet = [['荣誉证书（每行一个）']]
  if (data.honors && data.honors.length > 0) {
    data.honors.forEach((honor) => honorsSheet.push([honor]))
  } else {
    honorsSheet.push([''])
  }

  const workExpSheet = [['公司名称', '公司类型', '职位', '工作期间', '汇报对象', '下属人数', '晋升路径']]
  if (data.workExperiences && data.workExperiences.length > 0) {
    data.workExperiences.forEach((exp) => {
      workExpSheet.push([
        exp.company || '',
        exp.companyType || '',
        exp.position || '',
        exp.period || '',
        exp.reportTo || '',
        exp.subordinates || '',
        exp.promotionPath || '',
      ])
    })
  } else {
    workExpSheet.push(['', '', '', '', '', '', ''])
  }

  const workAchievementsSheet = [['工作经历序号（从1开始）', '工作业绩（每行一个）']]
  if (data.workExperiences && data.workExperiences.length > 0) {
    data.workExperiences.forEach((exp, index) => {
      if (exp.achievements && exp.achievements.length > 0) {
        exp.achievements.forEach((ach) => {
          workAchievementsSheet.push([index + 1, ach])
        })
      }
    })
  }
  if (workAchievementsSheet.length === 1) workAchievementsSheet.push(['1', ''])

  const workResponsibilitiesSheet = [['工作经历序号（从1开始）', '工作内容（每行一个）']]
  if (data.workExperiences && data.workExperiences.length > 0) {
    data.workExperiences.forEach((exp, index) => {
      if (exp.responsibilities && exp.responsibilities.length > 0) {
        exp.responsibilities.forEach((resp) => {
          workResponsibilitiesSheet.push([index + 1, resp])
        })
      }
    })
  }
  if (workResponsibilitiesSheet.length === 1) workResponsibilitiesSheet.push(['1', ''])

  const projectsSheet = [['项目名称', '项目期间', '担任角色']]
  if (data.projects && data.projects.length > 0) {
    data.projects.forEach((project) => {
      projectsSheet.push([project.name || '', project.period || '', project.role || ''])
    })
  } else {
    projectsSheet.push(['', '', ''])
  }

  const projectDescSheet = [['项目序号（从1开始）', '项目描述（每行一个）']]
  if (data.projects && data.projects.length > 0) {
    data.projects.forEach((project, index) => {
      if (project.description && project.description.length > 0) {
        project.description.forEach((desc) => {
          projectDescSheet.push([index + 1, desc])
        })
      }
    })
  }
  if (projectDescSheet.length === 1) projectDescSheet.push(['1', ''])

  const educationSheet = [
    ['字段', '值'],
    ['学校名称', data.education?.school || ''],
    ['学校级别', data.education?.level || ''],
    ['就读期间', data.education?.period || ''],
    ['专业', data.education?.major || ''],
    ['学历', data.education?.degree || ''],
    ['学制（年）', data.education?.duration || ''],
    ['入学年', data.education.startYear],
    ['入学月', data.education.startMonth],
    ['毕业年', data.education.endYear],
    ['毕业月', data.education.endMonth],
  ]

  const educationAchievementsSheet = [['在校成就（每行一个）']]
  if (data.education?.achievements && data.education.achievements.length > 0) {
    data.education.achievements.forEach((ach) => {
      educationAchievementsSheet.push([ach])
    })
  } else {
    educationAchievementsSheet.push([''])
  }

  const tabs = {
    个人信息: personalInfoSheet,
    作品集: worksSheet,
    专业标签: tagsSheet,
    可复用能力: reusableCapabilitiesSheet,
    求职目标: careerObjectiveSheet,
    个人优势: advantagesSheet,
    荣誉证书: honorsSheet,
    工作经历: workExpSheet,
    工作业绩: workAchievementsSheet,
    工作内容: workResponsibilitiesSheet,
    项目经历: projectsSheet,
    项目描述: projectDescSheet,
    教育背景: educationSheet,
    在校成就: educationAchievementsSheet,
    自定义模块: [['模块名称', '自定义内容'], ...data.custom.map((item) => [item.name, item.body])],
  }
  for (const [label, rows] of Object.entries(tabs)) {
    const sheet = workbook.addWorksheet(label, { views: [{ state: 'frozen', ySplit: 1 }] })
    sheet.addRows(rows)
    sheet.columns.forEach((col, i) => {
      col.width = rows[0].length === 1 || i === 1 ? 70 : 26
      col.alignment = { vertical: 'middle', wrapText: true }
    })
    sheet.getRow(1).eachCell((cell) => {
      cell.font = { bold: true, color: { argb: 'FFFFFFFF' } }
      cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF5446D2' } }
    })
    sheet.getRow(1).height = 26
  }
  const url = URL.createObjectURL(
    new Blob([await workbook.xlsx.writeBuffer()], {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
  )
  const link = document.createElement('a')
  link.href = url
  link.download = 'EasyResume.xlsx'
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
  return true
}

export async function ImportResumeExcel(file) {
  const workbook = new ExcelJS.Workbook()
  await workbook.xlsx.load(await file.arrayBuffer())
  if (!workbook.getWorksheet('个人信息')) throw Error('工作簿缺少个人信息表，请导入 EasyResume 的表格')
  const result = GetDefaultResumeData()
  function getSheetData(name) {
    const rows = []
    workbook.getWorksheet(name)?.eachRow((row) => {
      const cells = []
      row.eachCell({ includeEmpty: true }, (cell) => cells.push(cell.text))
      rows.push(cells)
    })
    return rows
  }
  const personalInfoData = getSheetData('个人信息')
  personalInfoData.forEach((row, index) => {
    if (index === 0) return
    const [field, value] = row
    if (field && value) {
      switch (field) {
        case '姓名':
          result.personalInfo.name = value
          break
        case '职位':
          result.personalInfo.title = value
          break
        case '电话':
          result.personalInfo.phone = value
          break
        case '邮箱':
          result.personalInfo.email = value
          break
        case '年龄':
          result.personalInfo.age = value
          break
        case '博客':
          result.personalInfo.blog = value
          break
        case 'GitHub':
          result.personalInfo.github = value
          break
        case '目标城市':
          result.personalInfo.targetCity = value
          break
      }
    }
  })

  const worksData = getSheetData('作品集')
  result.personalInfo.works = []
  worksData.forEach((row, index) => {
    if (index === 0) return
    const [name, url] = row
    if (name || url) {
      result.personalInfo.works.push({ name: name || '', url: url || '' })
    }
  })

  const tagsData = getSheetData('专业标签')
  result.tags = []
  tagsData.forEach((row, index) => {
    if (index === 0) return
    const [tag] = row
    if (tag) result.tags.push(tag)
  })

  const reusableCapabilitiesData = getSheetData('可复用能力')
  result.reusableCapabilities = []
  reusableCapabilitiesData.forEach((row, index) => {
    if (index === 0) return
    const [cap] = row
    if (cap) result.reusableCapabilities.push(cap)
  })

  const careerObjectiveData = getSheetData('求职目标')
  if (careerObjectiveData.length > 1 && careerObjectiveData[1] && careerObjectiveData[1][0]) {
    result.careerObjective = careerObjectiveData[1][0]
  } else {
    result.careerObjective = ''
  }

  const advantagesData = getSheetData('个人优势')
  result.advantages = []
  advantagesData.forEach((row, index) => {
    if (index === 0) return
    const [adv] = row
    if (adv) result.advantages.push(adv)
  })

  const honorsData = getSheetData('荣誉证书')
  result.honors = []
  honorsData.forEach((row, index) => {
    if (index === 0) return
    const [honor] = row
    if (honor) result.honors.push(honor)
  })

  const workExpData = getSheetData('工作经历')
  result.workExperiences = []
  workExpData.forEach((row, index) => {
    if (index === 0) return
    const [company, companyType, position, period, reportTo, subordinates, promotionPath] = row
    if (company || position) {
      result.workExperiences.push({
        company: company || '',
        companyType: companyType || '',
        position: position || '',
        period: period || '',
        reportTo: reportTo || '',
        subordinates: subordinates || '',
        promotionPath: promotionPath || '',
        achievements: [],
        responsibilities: [],
      })
    }
  })

  const workAchievementsData = getSheetData('工作业绩')
  workAchievementsData.forEach((row, index) => {
    if (index === 0) return
    const [workIndex, achievement] = row
    if (workIndex && achievement) {
      const idx = parseInt(workIndex) - 1
      if (idx >= 0 && idx < result.workExperiences.length) {
        if (!result.workExperiences[idx].achievements) {
          result.workExperiences[idx].achievements = []
        }
        result.workExperiences[idx].achievements.push(achievement)
      }
    }
  })

  const workResponsibilitiesData = getSheetData('工作内容')
  workResponsibilitiesData.forEach((row, index) => {
    if (index === 0) return
    const [workIndex, responsibility] = row
    if (workIndex && responsibility) {
      const idx = parseInt(workIndex) - 1
      if (idx >= 0 && idx < result.workExperiences.length) {
        if (!result.workExperiences[idx].responsibilities) {
          result.workExperiences[idx].responsibilities = []
        }
        result.workExperiences[idx].responsibilities.push(responsibility)
      }
    }
  })

  const projectsData = getSheetData('项目经历')
  result.projects = []
  projectsData.forEach((row, index) => {
    if (index === 0) return
    const [name, period, role] = row
    if (name) {
      result.projects.push({
        name: name || '',
        period: period || '',
        role: role || '',
        description: [],
      })
    }
  })

  const projectDescData = getSheetData('项目描述')
  projectDescData.forEach((row, index) => {
    if (index === 0) return
    const [projectIndex, desc] = row
    if (projectIndex && desc) {
      const idx = parseInt(projectIndex) - 1
      if (idx >= 0 && idx < result.projects.length) {
        if (!result.projects[idx].description) {
          result.projects[idx].description = []
        }
        result.projects[idx].description.push(desc)
      }
    }
  })

  const educationData = getSheetData('教育背景')
  educationData.forEach((row, index) => {
    if (index === 0) return
    const [field, value] = row
    if (field && value !== undefined && value !== '') {
      switch (field) {
        case '入学年':
          result.education.startYear = Number(value)
          break
        case '入学月':
          result.education.startMonth = Number(value)
          break
        case '毕业年':
          result.education.endYear = Number(value)
          break
        case '毕业月':
          result.education.endMonth = Number(value)
          break
        case '学校名称':
          result.education.school = value
          break
        case '学校级别':
          result.education.level = value
          break
        case '就读期间':
          result.education.period = value
          break
        case '专业':
          result.education.major = value
          break
        case '学历':
          result.education.degree = value
          break
        case '学制（年）':
          result.education.duration = value ? parseInt(value) : null
          break
      }
    }
  })

  const educationAchievementsData = getSheetData('在校成就')
  result.education.achievements = []
  educationAchievementsData.forEach((row, index) => {
    if (index === 0) return
    const [ach] = row
    if (ach) result.education.achievements.push(ach)
  })

  result.custom = getSheetData('自定义模块')
    .slice(1)
    .map((row) => ({ name: row[0], body: row[1] }))

  return result
}
