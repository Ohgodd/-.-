import Icon from './CabinetIcon'
import { volunteerStatuses } from './volunteer-options'
import './volunteer.css'

export function VolunteerAccess() {
  return (
    <section className="vol-access">
      <h3>Ваши возможности до одобрения</h3>
      <p>
        Пока команда рассматривает заявку, вам доступны профиль и её текущий
        статус.
      </p>
      {[
        ['user', 'Профиль', 'Редактирование личных данных', true],
        ['file', 'Статус заявки', 'Отслеживание рассмотрения', true],
        ['chat', 'Обращения', 'После одобрения и запуска раздела', false],
        ['cap', 'Обучение', 'После одобрения и запуска раздела', false],
        ['calendar', 'Мероприятия', 'После одобрения и запуска раздела', false],
        ['people', 'Сообщество', 'После одобрения и запуска раздела', false],
      ].map(([icon, title, text, available]) => (
        <div className="vol-access-row" key={title}>
          <span className="vol-icon">
            <Icon name={icon} />
          </span>
          <span>
            <strong>{title}</strong>
            <small>{text}</small>
          </span>
          {available ? <b>Доступно</b> : <Icon name="lock" />}
        </div>
      ))}
    </section>
  )
}

export default function VolunteerStatus({
  profile,
  submitted = false,
  mentor = false,
}) {
  const status = profile?.status || 'pending'
  return (
    <section
      className={`vol-status-panel ${status}`}
      aria-label={`Статус заявки ${mentor ? 'наставника' : 'волонтёра'}`}
    >
      <div className="vol-status-title">
        <span className="vol-status-symbol">
          <Icon
            name={
              status === 'pending'
                ? 'clock'
                : status === 'approved'
                  ? 'user'
                  : 'info'
            }
          />
        </span>
        <div>
          <small>Статус заявки</small>
          <h2>{volunteerStatuses[status] || volunteerStatuses.pending}</h2>
        </div>
      </div>
      <p>
        {status === 'pending'
          ? submitted
            ? 'Ваша заявка отправлена команде ИМЮ.РФ. Мы проверим анкету и обновим статус в вашем профиле.'
            : 'Команда ИМЮ.РФ рассматривает вашу заявку. Статус обновится здесь после решения куратора.'
          : status === 'approved'
            ? mentor
              ? 'Ваше участие подтверждено. Рабочий кабинет наставника пока готовится.'
              : 'Ваше участие подтверждено. Вы можете брать обращения в работу и помогать заявителям.'
            : 'По вашей заявке принято решение. При необходимости свяжитесь с командой проекта.'}
      </p>
      {profile?.review_note && (
        <div className="vol-review-note">
          <strong>Комментарий команды</strong>
          <p>{profile.review_note}</p>
        </div>
      )}
      {profile?.submitted_at && (
        <small className="vol-status-date">
          Отправлена{' '}
          {new Date(profile.submitted_at).toLocaleDateString('ru-RU')}
        </small>
      )}
    </section>
  )
}
