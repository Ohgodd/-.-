import Icon from './CabinetIcon'
import {
  emptyWorkplace,
  legalExperience,
  legalSpecializations,
} from './mentor-options'

export default function MentorExperience({ details, setDetails, month }) {
  function changeJob(index, key, value) {
    setDetails((current) => ({
      ...current,
      workplaces: current.workplaces.map((job, i) =>
        i === index
          ? {
              ...job,
              [key]: value,
              ...(key === 'current' && value ? { end_month: '' } : {}),
            }
          : job,
      ),
    }))
  }
  const field = (name) => ({
    value: details[name],
    onChange: (e) =>
      setDetails((current) => ({ ...current, [name]: e.target.value })),
  })
  return (
    <div className="mentor-experience">
      <p className="mentor-section-note">
        Укажите хотя бы одно место работы. Для частной практики можно написать
        «Работаю на себя».
      </p>
      {details.workplaces.map((job, index) => (
        <section
          className="mentor-job"
          key={index}
          aria-label={`Место работы ${index + 1}`}
        >
          <div className="mentor-job-heading">
            <h3>Место работы {index + 1}</h3>
            {details.workplaces.length > 1 && (
              <button
                type="button"
                aria-label={`Удалить место работы ${index + 1}`}
                onClick={() =>
                  setDetails((current) => ({
                    ...current,
                    workplaces: current.workplaces.filter(
                      (_, i) => i !== index,
                    ),
                  }))
                }
              >
                <Icon name="close" />
                Удалить
              </button>
            )}
          </div>
          <div className="reg-fields">
            {[
              ['organization', 'Организация / частная практика'],
              ['position', 'Должность'],
            ].map(([name, label]) => (
              <label className="reg-field vol-field" key={name}>
                <span>
                  {label} <em>*</em>
                </span>
                <input
                  name={`workplace-${index}-${name}`}
                  value={job[name]}
                  required
                  maxLength={200}
                  onChange={(e) => changeJob(index, name, e.target.value)}
                />
              </label>
            ))}
            <label className="reg-field vol-field">
              <span>
                Начало работы <em>*</em>
              </span>
              <input
                name={`workplace-${index}-start_month`}
                type="month"
                min="1900-01"
                max={month}
                value={job.start_month}
                required
                onChange={(e) =>
                  changeJob(index, 'start_month', e.target.value)
                }
              />
            </label>
            {!job.current && (
              <label className="reg-field vol-field">
                <span>
                  Окончание работы <em>*</em>
                </span>
                <input
                  name={`workplace-${index}-end_month`}
                  type="month"
                  min={job.start_month || '1900-01'}
                  max={month}
                  value={job.end_month}
                  required
                  onChange={(e) =>
                    changeJob(index, 'end_month', e.target.value)
                  }
                />
              </label>
            )}
          </div>
          <label className="mentor-current">
            <input
              type="checkbox"
              checked={job.current}
              onChange={(e) => changeJob(index, 'current', e.target.checked)}
            />
            Работаю здесь сейчас
          </label>
          <label className="reg-field vol-field">
            <span>Обязанности и направления работы (необязательно)</span>
            <textarea
              name={`workplace-${index}-duties`}
              rows={3}
              maxLength={1000}
              value={job.duties}
              onChange={(e) => changeJob(index, 'duties', e.target.value)}
            />
          </label>
        </section>
      ))}
      <button
        type="button"
        className="button button-outline mentor-add-job"
        disabled={details.workplaces.length >= 10}
        onClick={() =>
          setDetails((current) => ({
            ...current,
            workplaces: [...current.workplaces, emptyWorkplace()],
          }))
        }
      >
        <Icon name="plus" />
        Добавить место работы
      </button>
      <label className="reg-field vol-field">
        <span>
          Общий юридический стаж <em>*</em>
        </span>
        <select name="legal_experience" required {...field('legal_experience')}>
          <option value="">Выберите стаж</option>
          {Object.entries(legalExperience).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <fieldset className="vol-interests">
        <legend>
          Специализации <em>*</em>
        </legend>
        <div>
          {Object.entries(legalSpecializations).map(([key, label]) => (
            <label key={key}>
              <input
                type="checkbox"
                checked={details.specializations.includes(key)}
                onChange={(e) =>
                  setDetails((current) => ({
                    ...current,
                    specializations: e.target.checked
                      ? [...current.specializations, key]
                      : current.specializations.filter(
                          (value) => value !== key,
                        ),
                  }))
                }
              />
              <Icon name="scales" />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="reg-field vol-field">
        <span>Опыт наставничества или преподавания (необязательно)</span>
        <textarea
          name="mentoring_experience"
          rows={4}
          maxLength={1000}
          {...field('mentoring_experience')}
        />
      </label>
      <label className="reg-field vol-field">
        <span>Ссылка на профессиональный профиль (необязательно)</span>
        <input
          name="professional_url"
          type="url"
          placeholder="https://…"
          maxLength={2048}
          {...field('professional_url')}
        />
      </label>
    </div>
  )
}
