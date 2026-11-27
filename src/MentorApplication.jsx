import { useState } from 'react'
import { api } from './api'
import Icon from './CabinetIcon'
import VolunteerStatus from './VolunteerStatus'
import {
  educationLevels,
  studyForms,
  volunteerInterests,
  weeklyHours,
  participationFormats,
} from './volunteer-options'
import { professionalSummary } from './mentor-options'

export default function MentorApplication({ user }) {
  const [error, setError] = useState('')
  const profile = user.mentor_profile
  const details = profile?.details
  async function download() {
    try {
      setError('')
      const blob = await api('/mentors/me/proof', { download: true })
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
      <h1>Заявка наставника</h1>
      <p className="lk-lead">
        {user.first_name}, здесь находятся ваша анкета и текущий статус
        рассмотрения.
      </p>
      <div className="vol-cabinet-columns">
        <div>
          <div className="lk-card vol-application-card">
            <VolunteerStatus profile={profile} mentor />
            <a className="lk-button secondary" href="/dashboard/profile">
              Перейти в профиль
              <Icon name="arrow" />
            </a>
          </div>
          {details && (
            <article className="lk-card vol-application-details">
              <h2>Ваша анкета</h2>
              {[
                [
                  'Образование',
                  `${details.institution}\n${details.faculty} · ${details.specialty}\n${educationLevels[details.education_level]} · ${studyForms[details.study_form]}\nГод поступления: ${details.admission_year}${details.education_experience ? '\n' + details.education_experience : ''}`,
                ],
                ['Профессиональный опыт', professionalSummary(details)],
                ['Мотивация', details.motivation],
                ['Дополнительный опыт', details.experience],
                [
                  'Направления участия',
                  volunteerInterests
                    .filter(([key]) => details.interests.includes(key))
                    .map(([, label]) => label)
                    .join(' · '),
                ],
                [
                  'Формат участия',
                  `${weeklyHours[details.weekly_hours]} в неделю · ${participationFormats[details.participation_format]}`,
                ],
                ['Дополнительная информация', details.additional_info],
              ]
                .filter(([, value]) => value)
                .map(([label, value]) => (
                  <div className="lk-detail-block" key={label}>
                    <h3>{label}</h3>
                    <p>{value}</p>
                  </div>
                ))}
              {(profile.proof_filename || details.qualification_url) && (
                <div className="lk-detail-block">
                  <h3>Подтверждение образования</h3>
                  {profile.proof_filename && (
                    <button className="vol-proof-download" onClick={download}>
                      <Icon name="clip" />
                      {profile.proof_filename}
                      <Icon name="download" />
                    </button>
                  )}
                  {details.qualification_url && (
                    <a
                      className="vol-external-link"
                      href={details.qualification_url}
                      target="_blank"
                      rel="noreferrer"
                    >
                      Открыть подтверждение ↗
                    </a>
                  )}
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
          <section className="vol-access">
            <h3>Заявка на участие</h3>
            <p>
              После отправки команда проверяет образование и профессиональный
              опыт. Статус изменится после решения по заявке.
            </p>
            <p>
              Сейчас доступны анкета и профиль. Рабочий кабинет наставника
              находится в разработке.
            </p>
          </section>
        </aside>
      </div>
    </section>
  )
}
