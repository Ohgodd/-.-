export const workStatuses = {
  accepted: ['Новое', 'file'],
  in_progress: ['В работе', 'clock'],
  awaiting_response: ['Ожидает уточнения', 'hourglass'],
  answer_ready: ['Ответ готов', 'file'],
  resolved: ['Ответ отправлен', 'check'],
}
export const workTopics = {
  labor: 'Трудовое право',
  consumer: 'Защита прав потребителей',
  documents: 'Договоры и документы',
  education: 'Учебные вопросы',
  other: 'Другое',
}
export const workDate = (value) =>
  value
    ? new Date(value).toLocaleString('ru-RU', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
    : '—'
