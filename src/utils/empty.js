export const GetDefaultResumeData = () => ({
  personalInfo: {
    name: '',
    title: '',
    phone: '',
    email: '',
    age: '',
    blog: '',
    github: '',
    targetCity: '',
    works: []
  },
  sectionOrder: ['tags', 'reusableCapabilities', 'careerObjective', 'advantages', 'education', 'workExperiences', 'honors', 'projects'],
  tags: [],
  reusableCapabilities: [],
  careerObjective: '',
  advantages: [],
  honors: [],
  workExperiences: [],
  projects: [],
  education: {
    school: '',
    level: '',
    period: '',
    major: '',
    degree: '',
    duration: null,
    startYear: null,
    startMonth: null,
    endYear: null,
    endMonth: null,
    achievements: []
  }
})
