export const legalExperience = {
  under_1: 'Менее года',
  '1_3': '1–3 года',
  '3_5': '3–5 лет',
  '5_10': '5–10 лет',
  over_10: 'Более 10 лет',
}
export const legalSpecializations = {
  labor: 'Трудовое право',
  civil: 'Гражданское право',
  family: 'Семейное право',
  housing: 'Жилищное право',
  consumer: 'Защита прав потребителей',
  administrative: 'Административное право',
  criminal: 'Уголовное право',
  other: 'Другое',
}
export const emptyWorkplace = () => ({
  organization: '',
  position: '',
  start_month: '',
  end_month: '',
  current: false,
  duties: '',
})
export function professionalSummary(details) {
  return [
    ...(details.workplaces || []).map(
      (job) =>
        `${job.organization} — ${job.position}\n${job.start_month} — ${job.current ? 'по настоящее время' : job.end_month}${job.duties ? '\n' + job.duties : ''}`,
    ),
    `Юридический стаж: ${legalExperience[details.legal_experience] || 'Не указан'}`,
    `Специализации: ${(details.specializations || []).map((key) => legalSpecializations[key]).join(' · ')}`,
    details.mentoring_experience &&
      `Опыт наставничества: ${details.mentoring_experience}`,
    details.professional_url,
  ]
    .filter(Boolean)
    .join('\n\n')
}
