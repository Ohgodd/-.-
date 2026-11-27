import { useState } from 'react'
import Icon from './CabinetIcon'
import VolunteerStatus, { VolunteerAccess } from './VolunteerStatus'
import { api } from './api'
import {
  educationLevels,
  participationFormats,
  studyForms,
  volunteerInterests,
  weeklyHours,
} from './volunteer-options'

export default function VolunteerApplication({ user }) {
  const [error, setError] = useState('')
  const profile = user.volunteer_profile
  const details = profile?.details
  async function download() {
    try {
      setError('')
      const blob = await api('/volunteers/me/proof', { download: true })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = profile.proof_filename
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    } catch (e) {
      setError(e.message)
    }
  }
  return (
    <section className="vol-cabinet">
      <h1>Заявка волонтёра</h1>
      <p className="lk-lead">
        {user.first_name}, здесь можно проверить статус участия и просмотреть
        свою анкету.
      </p>
      <div className="vol-cabinet-columns">
        <div>
          <div className="lk-card vol-application-card">
            <VolunteerStatus profile={profile} />
            <a className="lk-button secondary" href="/dashboard/profile">
              Перейти в профиль <Icon name="arrow" />
            </a>
          </div>
          {details && (
            <article className="lk-card vol-application-details">
              <h2>Ваша анкета</h2>
              {[
                [
                  'Образование',
                  `${details.institution}\n${details.faculty} · ${details.specialty}\n${educationLevels[details.education_level]} · ${studyForms[details.study_form]}\n${details.admission_year}–${details.graduation_year}`,
                ],
                ['Мотивация', details.motivation],
                ['Опыт', details.experience],
                ['Об учебном опыте', details.education_experience],
                [
                  'Направления',
                  volunteerInterests
                    .filter(([key]) => details.interests.includes(key))
                    .map(([, text]) => text)
                    .join(' · '),
                ],
                [
                  'Формат участия',
                  `${weeklyHours[details.weekly_hours]} в неделю · ${participationFormats[details.participation_format]}`,
                ],
                ['Дополнительная информация', details.additional_info],
              ]
                .filter(([, text]) => text)
                .map(([title, text]) => (
                  <div className="lk-detail-block" key={title}>
                    <h3>{title}</h3>
                    <p>{text}</p>
                  </div>
                ))}
              {(profile.proof_filename || details.student_id_url) && (
                <div className="lk-detail-block">
                  <h3>Подтверждение обучения</h3>
                  {profile.proof_filename && (
                    <button className="vol-proof-download" onClick={download}>
                      <Icon name="clip" />
                      {profile.proof_filename}
                      <Icon name="download" />
                    </button>
                  )}
                  {details.student_id_url && (
                    <a
                      className="vol-external-link"
                      href={details.student_id_url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Открыть ссылку на подтверждение ↗
                    </a>
                  )}{' '}
                  {error && (
                    <p className="lk-error" role="alert">
                      {error}
                    </p>
                  )}
                </div>
              )}
            </article>
          )}
        </div>
        <aside>
          {profile?.status === 'approved' ? (
            <section className="lk-card work-info-card">
              <h2>Работа с обращениями</h2>
              <p className="work-muted-note">
                Выберите вопрос, с которым готовы помочь, и возьмите его в
                работу.
              </p>
              <a className="lk-button" href="/dashboard/available">
                Доступные обращения <Icon name="arrow" />
              </a>
            </section>
          ) : (
            <VolunteerAccess />
          )}
        </aside>
      </div>
    </section>
  )
}
