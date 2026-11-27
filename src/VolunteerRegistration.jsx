import { useEffect, useRef, useState } from 'react'
import { api, saveAuth } from './api'
import Icon from './CabinetIcon'
import VolunteerStatus, { VolunteerAccess } from './VolunteerStatus'
import {
  educationLevels,
  participationFormats,
  studyForms,
  volunteerInterests,
  weeklyHours,
} from './volunteer-options'
import './volunteer.css'
import DemoVerification from './DemoVerification'
import { demoContactsVerified } from './demo-verification'
import { MAX_ATTACHMENT_BYTES } from './attachments'
import MentorExperience from './MentorExperience'
import { emptyWorkplace, professionalSummary } from './mentor-options'

const defaults = {
  institution: '',
  faculty: '',
  specialty: '',
  course: '1',
  study_form: 'full_time',
  education_level: 'higher',
  admission_year: '',
  graduation_year: '',
  student_id_url: '',
  education_experience: '',
  motivation: '',
  experience: '',
  interests: [],
  weekly_hours: '5_10',
  participation_format: 'online',
  additional_info: '',
}
function Input({
  label,
  value,
  onChange,
  required = true,
  multiline = false,
  maxLength,
  ...props
}) {
  const Tag = multiline ? 'textarea' : 'input'
  return (
    <label className="reg-field vol-field">
      <span>
        {label}
        {required && <em> *</em>}
      </span>
      <Tag
        value={value}
        onChange={onChange}
        required={required}
        maxLength={maxLength}
        {...props}
      />
      {multiline && (
        <small>
          {value.length}/{maxLength}
        </small>
      )}
    </label>
  )
}
function Select({ label, value, onChange, options }) {
  return (
    <label className="reg-field vol-field">
      <span>
        {label} <em>*</em>
      </span>
      <select value={value} onChange={onChange} required>
        {Object.entries(options).map(([key, text]) => (
          <option key={key} value={key}>
            {text}
          </option>
        ))}
      </select>
    </label>
  )
}

export default function VolunteerRegistration({ form, setForm, roleSelector }) {
  const mentor = form.role === 'mentor'
  const role = mentor ? 'mentor' : 'volunteer'
  const draftKey = `imyu_${role}_draft`
  const motivationStep = mentor ? 3 : 2
  const reviewStep = mentor ? 4 : 3
  function initialDetails() {
    if (!mentor) return { ...defaults }
    const {
      course: _course,
      graduation_year: _graduation,
      student_id_url: _url,
      ...common
    } = defaults
    return {
      ...common,
      qualification_url: '',
      workplaces: [emptyWorkplace()],
      legal_experience: '',
      specializations: [],
      mentoring_experience: '',
      professional_url: '',
    }
  }
  const [step, setStep] = useState(0)
  const [details, setDetails] = useState(initialDetails)
  const [proof, setProof] = useState(null)
  const [confirmed, setConfirmed] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const [showPassword, setShowPassword] = useState(false)
  const [hasDraft, setHasDraft] = useState(() => {
    try {
      return !!sessionStorage.getItem(draftKey)
    } catch {
      return false
    }
  })
  const title = useRef(null)
  const [today] = useState(() => new Date().toLocaleDateString('sv-SE'))
  const year = Number(today.slice(0, 4))
  useEffect(() => {
    document.title = `Регистрация ${mentor ? 'наставника' : 'волонтёра'} — ИМЮ.РФ`
  }, [mentor])
  const personal = (name) => ({
    value: form[name],
    onChange: (e) => {
      setForm((f) => ({ ...f, [name]: e.target.value }))
      setConfirmed(false)
    },
  })
  const detail = (name) => ({
    value: details[name],
    onChange: (e) => {
      setDetails((d) => ({ ...d, [name]: e.target.value }))
      setConfirmed(false)
    },
  })
  function go(next) {
    setStep(next)
    setError('')
    setNotice('')
    requestAnimationFrame(() => title.current?.focus())
  }
  function saveDraft() {
    try {
      const personal = Object.fromEntries(
        [
          'firstName',
          'lastName',
          'birthDate',
          'city',
          'email',
          'phone',
          'telegram',
        ].map((key) => [key, form[key]]),
      )
      sessionStorage.setItem(draftKey, JSON.stringify({ personal, details }))
      setHasDraft(true)
      setNotice(
        'Черновик сохранён в этой вкладке. После перезагрузки можно восстановить анкету; пароль и файл нужно будет указать заново.',
      )
    } catch {
      setError('Не удалось сохранить черновик в браузере.')
    }
  }
  function restoreDraft() {
    try {
      const draft = JSON.parse(sessionStorage.getItem(draftKey))
      const personal = Object.fromEntries(
        [
          'firstName',
          'lastName',
          'birthDate',
          'city',
          'email',
          'phone',
          'telegram',
        ].map((key) => [
          key,
          typeof draft.personal?.[key] === 'string' ? draft.personal[key] : '',
        ]),
      )
      setForm((f) => ({
        ...f,
        ...personal,
        role,
        password: '',
        passwordRepeat: '',
        emailCode: '',
        phoneCode: '',
        demoVerification: {},
      }))
      setDetails({ ...initialDetails(), ...draft.details })
      setProof(null)
      setConfirmed(false)
      go(0)
      setNotice(
        'Черновик восстановлен. Введите пароль и при необходимости прикрепите файл заново.',
      )
    } catch {
      setError('Не удалось восстановить черновик.')
    }
  }
  function chooseProof(file) {
    if (!file) return
    if (
      !/\.(pdf|png|jpe?g)$/i.test(file.name) ||
      !file.size ||
      file.size > MAX_ATTACHMENT_BYTES
    ) {
      setError('Выберите PDF, JPG или PNG размером до 5 МБ.')
      return
    }
    setProof(file)
    setError('')
  }
  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setError('')
    setNotice('')
    if (step === 0) {
      if (
        ![form.firstName, form.lastName, form.city, form.telegram].every((v) =>
          v.trim(),
        ) ||
        !form.birthDate
      ) {
        setError('Заполните личные данные и Telegram.')
        return
      }
      if (form.phone.replace(/\D/g, '').length < 10) {
        setError('Проверьте номер телефона.')
        return
      }
      if (
        form.password.length < 8 ||
        !/\p{L}/u.test(form.password) ||
        !/\d/.test(form.password)
      ) {
        setError('Пароль должен содержать минимум 8 символов, буквы и цифры.')
        return
      }
      if (form.password !== form.passwordRepeat) {
        setError('Пароли не совпадают.')
        return
      }
    }
    if (
      step === 1 &&
      ((!mentor &&
        Number(details.graduation_year) < Number(details.admission_year)) ||
        Number(details.admission_year) > year)
    ) {
      setError('Проверьте годы поступления и окончания обучения.')
      return
    }
    if (
      step === motivationStep &&
      (!details.motivation.trim() || !details.interests.length)
    ) {
      setError('Расскажите о мотивации и выберите хотя бы одно направление.')
      return
    }
    if (
      mentor &&
      step === 2 &&
      (!details.legal_experience ||
        !details.specializations.length ||
        details.workplaces.some(
          (job) =>
            !job.organization.trim() ||
            !job.position.trim() ||
            !job.start_month ||
            (!job.current &&
              (!job.end_month || job.end_month < job.start_month)),
        ))
    ) {
      setError(
        'Заполните места работы, проверьте периоды и выберите стаж и хотя бы одну специализацию.',
      )
      return
    }
    if ((step === 0 || step === reviewStep) && !demoContactsVerified(form)) {
      setError('Запросите и введите демо-коды для почты и телефона: 123456.')
      return
    }
    if (step < reviewStep) {
      go(step + 1)
      return
    }
    if (!confirmed) {
      setError('Подтвердите данные и согласие перед отправкой.')
      return
    }
    setBusy(true)
    try {
      const body = new FormData()
      body.append(
        'payload',
        JSON.stringify({
          first_name: form.firstName,
          last_name: form.lastName,
          birth_date: form.birthDate,
          city: form.city,
          email: form.email,
          phone: form.phone,
          telegram: form.telegram,
          password: form.password,
          role,
          contact_method: 'email',
          consent_data: true,
          consent_rules: true,
          [role]: {
            ...details,
            admission_year: Number(details.admission_year),
            ...(mentor
              ? {
                  qualification_url: details.qualification_url.trim() || null,
                  professional_url: details.professional_url.trim() || null,
                  workplaces: details.workplaces.map((job) => ({
                    ...job,
                    end_month: job.current ? null : job.end_month,
                  })),
                }
              : {
                  graduation_year: Number(details.graduation_year),
                  student_id_url: details.student_id_url.trim() || null,
                }),
          },
        }),
      )
      if (proof) body.append('proof', proof)
      const auth = await api(`/auth/register-${role}`, {
        method: 'POST',
        body,
      })
      saveAuth(auth)
      setResult(auth.user)
      setForm((f) => ({ ...f, password: '', passwordRepeat: '' }))
      setProof(null)
      try {
        sessionStorage.removeItem(draftKey)
      } catch {
        /* Browser storage may be unavailable. */
      }
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  const steps = [
    'Личные данные',
    'Образование',
    ...(mentor ? ['Опыт работы'] : []),
    'Мотивация',
    'Отправка',
  ]
  return (
    <>
      <section
        className={`registration-form panel vol-form ${mentor ? 'mentor-form' : ''}`}
      >
        <ol className="registration-steps vol-steps">
          {steps.map((text, index) => (
            <li
              key={text}
              className={index <= step ? 'active' : ''}
              aria-current={index === step ? 'step' : undefined}
            >
              <span>{index < step ? <Icon name="check" /> : index + 1}</span>
              <div>
                <strong>{text}</strong>
              </div>
            </li>
          ))}
        </ol>
        {result ? (
          <div className="vol-submitted">
            <div className="vol-form-heading">
              <span className="vol-icon">
                <Icon name="clock" />
              </span>
              <div>
                <h2 ref={title} tabIndex={-1}>
                  Заявка отправлена
                </h2>
                <p>Спасибо за желание помогать вместе с ИМЮ.РФ.</p>
              </div>
            </div>
            <VolunteerStatus
              profile={
                mentor ? result.mentor_profile : result.volunteer_profile
              }
              submitted
              mentor={mentor}
            />
            <div className="vol-submitted-actions">
              <a className="button button-primary" href="/dashboard">
                Статус заявки и профиль <Icon name="arrow" />
              </a>
              <a className="button button-outline" href="/">
                На главную
              </a>
            </div>
          </div>
        ) : (
          <form onSubmit={submit}>
            {step === 0 && (
              <>
                {roleSelector}
                {hasDraft && (
                  <button
                    className="vol-restore"
                    type="button"
                    onClick={restoreDraft}
                  >
                    <Icon name="save" />
                    Восстановить черновик
                  </button>
                )}
              </>
            )}
            <div className="vol-form-heading">
              <span className="vol-icon">
                <Icon
                  name={
                    [
                      'user',
                      'cap',
                      ...(mentor ? ['case'] : []),
                      'heart',
                      'file',
                    ][step]
                  }
                />
              </span>
              <div>
                <h2 ref={title} tabIndex={-1}>
                  {
                    [
                      'Личные данные',
                      'Образование',
                      ...(mentor ? ['Профессиональный опыт'] : []),
                      'Мотивация',
                      'Проверьте данные перед отправкой',
                    ][step]
                  }
                </h2>
                <p>
                  {
                    [
                      'Расскажите о себе и создайте аккаунт для отслеживания заявки.',
                      'Эта информация поможет оценить вашу подготовку и подобрать направления участия.',
                      ...(mentor
                        ? [
                            'Расскажите о местах работы, юридическом стаже и специализации.',
                          ]
                        : []),
                      'Расскажите, почему хотите присоединиться к ИМЮ.РФ и как готовы помогать.',
                      'Убедитесь, что информация указана верно. Любой раздел можно изменить.',
                    ][step]
                  }
                </p>
              </div>
            </div>
            {step === 0 && (
              <>
                <div className="reg-fields">
                  <Input
                    label="Имя"
                    name="firstName"
                    autoComplete="given-name"
                    maxLength={80}
                    {...personal('firstName')}
                  />
                  <Input
                    label="Фамилия"
                    name="lastName"
                    autoComplete="family-name"
                    maxLength={80}
                    {...personal('lastName')}
                  />
                  <Input
                    label="Дата рождения"
                    name="birthDate"
                    type="date"
                    min="1900-01-01"
                    max={today}
                    {...personal('birthDate')}
                  />
                  <Input
                    label="Город"
                    name="city"
                    maxLength={100}
                    {...personal('city')}
                  />
                  <Input
                    label="Telegram"
                    name="telegram"
                    placeholder="@username"
                    maxLength={64}
                    {...personal('telegram')}
                  />
                  <Input
                    label="Email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    maxLength={254}
                    {...personal('email')}
                  />
                  <Input
                    label="Телефон"
                    name="phone"
                    type="tel"
                    autoComplete="tel"
                    maxLength={40}
                    {...personal('phone')}
                  />
                </div>
                <DemoVerification form={form} setForm={setForm} />
                <h3 className="field-section-title">Доступ к аккаунту</h3>
                <div className="reg-fields">
                  <Input
                    label="Пароль"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    minLength={8}
                    maxLength={128}
                    {...personal('password')}
                  />
                  <Input
                    label="Повторите пароль"
                    name="passwordRepeat"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    maxLength={128}
                    {...personal('passwordRepeat')}
                  />
                </div>
                <div className="password-hint">
                  <span>Не менее 8 символов, включая буквы и цифры.</span>
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                  >
                    {showPassword ? 'Скрыть пароль' : 'Показать пароль'}
                  </button>
                </div>
              </>
            )}
            {step === 1 && (
              <>
                <div className="reg-fields">
                  <Input
                    label="Учебное заведение"
                    name="institution"
                    placeholder="Например, МГЮА им. О. Е. Кутафина"
                    maxLength={200}
                    {...detail('institution')}
                  />
                  <Input
                    label="Факультет"
                    name="faculty"
                    maxLength={200}
                    {...detail('faculty')}
                  />
                  <Input
                    label="Направление подготовки / специальность"
                    name="specialty"
                    maxLength={200}
                    {...detail('specialty')}
                  />
                  {!mentor && (
                    <Select
                      label="Курс"
                      options={{
                        1: '1 курс',
                        2: '2 курс',
                        3: '3 курс',
                        4: '4 курс',
                        5: '5 курс',
                        6: '6 курс',
                        graduate: 'Обучение завершено',
                      }}
                      {...detail('course')}
                    />
                  )}
                  <Select
                    label="Форма обучения"
                    options={studyForms}
                    {...detail('study_form')}
                  />
                  <Select
                    label="Уровень образования"
                    options={educationLevels}
                    {...detail('education_level')}
                  />
                  <Input
                    label="Год поступления"
                    name="admission_year"
                    type="number"
                    min={1900}
                    max={year}
                    {...detail('admission_year')}
                  />
                  {!mentor && (
                    <Input
                      label="Ожидаемый год окончания"
                      name="graduation_year"
                      type="number"
                      min={1900}
                      max={2200}
                      {...detail('graduation_year')}
                    />
                  )}
                  <Input
                    label={
                      mentor
                        ? 'Ссылка на подтверждение образования / квалификации'
                        : 'Ссылка на подтверждение обучения'
                    }
                    name={mentor ? 'qualification_url' : 'student_id_url'}
                    type="url"
                    required={false}
                    maxLength={2048}
                    placeholder="https://…"
                    {...detail(mentor ? 'qualification_url' : 'student_id_url')}
                  />
                  <Input
                    label="Кратко об учебном опыте"
                    name="education_experience"
                    multiline
                    rows={3}
                    required={false}
                    maxLength={500}
                    {...detail('education_experience')}
                  />
                </div>
                <label
                  className="vol-proof"
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => {
                    e.preventDefault()
                    chooseProof(e.dataTransfer.files[0])
                  }}
                >
                  <Icon name="upload" />
                  <span>
                    <strong>Выберите файл или перетащите его сюда</strong>
                    <small>
                      {mentor
                        ? 'Подтверждение образования'
                        : 'Подтверждение обучения'}
                      : PDF, JPG, PNG до 5 МБ (необязательно)
                    </small>
                  </span>
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png"
                    onChange={(e) => {
                      chooseProof(e.target.files[0])
                      e.target.value = ''
                    }}
                  />
                </label>
                {proof && (
                  <div className="vol-proof-selected">
                    <Icon name="clip" />
                    <span>{proof.name}</span>
                    <button
                      type="button"
                      aria-label="Удалить подтверждение обучения"
                      onClick={() => setProof(null)}
                    >
                      <Icon name="close" />
                    </button>
                  </div>
                )}
              </>
            )}
            {mentor && step === 2 && (
              <MentorExperience
                details={details}
                setDetails={(update) => {
                  setDetails(update)
                  setConfirmed(false)
                }}
                month={today.slice(0, 7)}
              />
            )}
            {step === motivationStep && (
              <>
                <div className="reg-fields">
                  <Input
                    label={`Почему вы хотите стать ${mentor ? 'наставником' : 'волонтёром'}?`}
                    name="motivation"
                    multiline
                    rows={5}
                    maxLength={1000}
                    {...detail('motivation')}
                  />
                  <Input
                    label="Какой опыт у вас уже есть?"
                    name="experience"
                    multiline
                    rows={5}
                    required={false}
                    maxLength={1000}
                    {...detail('experience')}
                  />
                </div>
                <fieldset className="vol-interests">
                  <legend>
                    Интересующие направления <em>*</em>
                  </legend>
                  <div>
                    {volunteerInterests.map(([key, text, icon]) => (
                      <label
                        key={key}
                        className={
                          details.interests.includes(key) ? 'selected' : ''
                        }
                      >
                        <input
                          type="checkbox"
                          checked={details.interests.includes(key)}
                          onChange={(e) =>
                            setDetails((d) => ({
                              ...d,
                              interests: e.target.checked
                                ? [...d.interests, key]
                                : d.interests.filter((value) => value !== key),
                            }))
                          }
                        />
                        <Icon name={icon} />
                        <span>{text}</span>
                      </label>
                    ))}
                  </div>
                </fieldset>
                <div className="reg-fields">
                  <Select
                    label="Сколько времени готовы уделять в неделю?"
                    options={weeklyHours}
                    {...detail('weekly_hours')}
                  />
                  <Select
                    label="Предпочтительный формат участия"
                    options={participationFormats}
                    {...detail('participation_format')}
                  />
                </div>
                <Input
                  label="Дополнительная информация"
                  name="additional_info"
                  multiline
                  rows={3}
                  required={false}
                  maxLength={500}
                  {...detail('additional_info')}
                />
              </>
            )}
            {step === reviewStep && (
              <>
                <div className="vol-review">
                  {[
                    [
                      'Личные данные',
                      `${form.firstName} ${form.lastName}\n${form.birthDate} · ${form.city}\n${form.email}\n${form.phone} · ${form.telegram}`,
                      'user',
                      0,
                    ],
                    [
                      'Образование',
                      `${details.institution}\n${details.faculty} · ${details.specialty}\n${educationLevels[details.education_level]} · ${studyForms[details.study_form]}${mentor ? '' : ' · ' + (details.course === 'graduate' ? 'Обучение завершено' : details.course + ' курс')}\n${details.admission_year}${mentor ? ' — год поступления' : '–' + details.graduation_year}${details.education_experience ? '\n' + details.education_experience : ''}`,
                      'cap',
                      1,
                    ],
                    [
                      mentor
                        ? 'Подтверждение образования'
                        : 'Подтверждение обучения',
                      [
                        mentor
                          ? details.qualification_url
                          : details.student_id_url,
                        proof?.name,
                      ]
                        .filter(Boolean)
                        .join('\n') || 'Не приложено',
                      'clip',
                      1,
                    ],
                    ...(mentor
                      ? [
                          [
                            'Профессиональный опыт',
                            professionalSummary(details),
                            'case',
                            2,
                          ],
                        ]
                      : []),
                    [
                      'Мотивация и опыт',
                      `${details.motivation}${details.experience ? '\n\nОпыт: ' + details.experience : ''}${details.additional_info ? '\n\n' + details.additional_info : ''}`,
                      'heart',
                      motivationStep,
                    ],
                    [
                      'Интересующие направления',
                      volunteerInterests
                        .filter(([key]) => details.interests.includes(key))
                        .map(([, text]) => text)
                        .join(' · '),
                      'people',
                      motivationStep,
                    ],
                    [
                      'Формат участия',
                      `${weeklyHours[details.weekly_hours]} в неделю · ${participationFormats[details.participation_format]}`,
                      'clock',
                      motivationStep,
                    ],
                  ].map(([heading, text, icon, target]) => (
                    <div className="vol-review-row" key={heading}>
                      <span className="vol-icon">
                        <Icon name={icon} />
                      </span>
                      <div>
                        <h3>{heading}</h3>
                        <p>{text}</p>
                      </div>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => go(target)}
                      >
                        <Icon name="edit" />
                        Изменить
                      </button>
                    </div>
                  ))}
                </div>
                <label className="final-confirm">
                  <input
                    type="checkbox"
                    checked={confirmed}
                    onChange={(e) => setConfirmed(e.target.checked)}
                    required
                  />
                  <span>
                    Подтверждаю достоверность данных, соглашаюсь на{' '}
                    <a href="/personal-data" target="_blank" rel="noreferrer">
                      обработку персональных данных
                    </a>{' '}
                    и принимаю{' '}
                    <a href="/terms" target="_blank" rel="noreferrer">
                      правила платформы
                    </a>
                    .
                  </span>
                </label>
              </>
            )}
            {error && (
              <p className="reg-error" role="alert">
                {error}
              </p>
            )}
            {notice && (
              <p className="vol-notice" role="status">
                {notice}
              </p>
            )}
            <div className="vol-actions">
              {step > 0 && (
                <button
                  className="button button-outline"
                  type="button"
                  disabled={busy}
                  onClick={() => go(step - 1)}
                >
                  <Icon name="back" />
                  Назад
                </button>
              )}
              <button
                className="button button-outline"
                type="button"
                disabled={busy}
                onClick={saveDraft}
              >
                <Icon name="save" />
                Сохранить черновик
              </button>
              <button
                className="button button-primary"
                type="submit"
                disabled={busy}
              >
                {busy
                  ? 'Отправляем…'
                  : step === reviewStep
                    ? 'Отправить заявку'
                    : 'Продолжить'}
                <Icon name="arrow" />
              </button>
            </div>
          </form>
        )}
      </section>
      <aside className="registration-info vol-info">
        <section className="vol-info-note">
          <span className="vol-icon">
            <Icon name="info" />
          </span>
          <div>
            <h3>
              {step === 1
                ? 'Зачем нужна информация об образовании?'
                : 'Как проходит рассмотрение?'}
            </h3>
            <p>
              {step === 1
                ? 'Эти данные помогут оценить вашу подготовку и подобрать подходящие направления участия. Подтверждение обучения можно приложить файлом или ссылкой.'
                : 'После отправки заявка получит статус «На рассмотрении». Команда проверит анкету и обновит статус в вашем профиле.'}
            </p>
          </div>
        </section>
        <section className="vol-side-status">
          <Icon name="clock" />
          <div>
            <small>Статус после отправки</small>
            <strong>На рассмотрении</strong>
            <p>Решение принимает команда проекта.</p>
          </div>
        </section>
        <VolunteerAccess />
      </aside>
    </>
  )
}
