import { useEffect, useRef, useState } from 'react'
import './registration.css'
import { api, getToken, saveAuth } from './api'
import VolunteerRegistration from './VolunteerRegistration'
import DemoVerification from './DemoVerification'
import { demoContactsVerified } from './demo-verification'

const roles = {
  applicant: ['Заявитель', 'Получить бесплатную юридическую помощь', '♙'],
  volunteer: ['Волонтёр', 'Помогать гражданам вместе с командой', '♧'],
  mentor: ['Наставник', 'Руководить и поддерживать студентов-волонтёров', '◇'],
}
const roleFromUrl = () => {
  const value = new URLSearchParams(location.search).get('role')
  return roles[value] ? value : 'applicant'
}

function Glyph({ symbol }) {
  const shapes = {
    '♙': (
      <>
        <circle cx="12" cy="7" r="4" />
        <path d="M4 22v-3a8 8 0 0 1 16 0v3Z" />
      </>
    ),
    '♧': (
      <>
        <circle cx="9" cy="7" r="3.5" />
        <path d="M2 21v-3a7 7 0 0 1 14 0v3ZM17 4a4 4 0 0 1 0 8m1 3a5 5 0 0 1 4 5v1" />
      </>
    ),
    '◇': (
      <>
        <path d="m2 8 10-5 10 5-10 5ZM5 10v7l7 4 7-4v-7M22 8v8" />
      </>
    ),
    '☏': (
      <>
        <path d="M3 13v-2a9 9 0 0 1 18 0v7q0 4-7 4M3 12H1v7h4v-7Zm16 0h4v7h-4Z" />
      </>
    ),
    '♢': <path d="M12 2 3 6v6c0 5 9 10 9 10s9-5 9-10V6Zm-5 9 4 4 6-6" />,
    '▤': <path d="M5 2h10l5 5v15H5ZM14 2v6h6M9 12h7M9 16h5" />,
    '☷': (
      <>
        <path d="M9 5h12M9 12h12M9 19h12" />
        <circle cx="3" cy="5" r="1" />
        <circle cx="3" cy="12" r="1" />
        <circle cx="3" cy="19" r="1" />
      </>
    ),
    '⌁': (
      <path d="m8 12 7-7a4 4 0 0 1 6 6L10 22a6 6 0 0 1-8-8L13 3m-7 13 10-10" />
    ),
    '➤': <path d="m2 10 20-8-7 20-4-9-9-3Zm9 3L22 2" />,
    '▣': (
      <>
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <circle cx="8" cy="10" r="2" />
        <path d="M5 16q3-5 6 0m3-7h5m-5 5h5" />
      </>
    ),
    '▦': (
      <>
        <rect x="3" y="4" width="18" height="18" rx="2" />
        <path d="M7 2v5m10-5v5M3 10h18" />
      </>
    ),
    '✉': (
      <>
        <rect x="2" y="4" width="20" height="16" rx="2" />
        <path d="m2 5 10 8L22 5" />
      </>
    ),
    '✓': <path d="m4 12 5 5L20 6" />,
  }
  return (
    <svg
      className="reg-glyph"
      width="26"
      height="26"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {shapes[symbol] || shapes['♢']}
    </svg>
  )
}

export function AuthMenu() {
  const authenticated = !!getToken()
  const [open, setOpen] = useState(false)
  const root = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = (e) => {
      if (!root.current?.contains(e.target)) setOpen(false)
    }
    const escape = (e) => {
      if (e.key === 'Escape') {
        setOpen(false)
        root.current?.querySelector('button')?.focus()
      }
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', escape)
    }
  }, [open])
  if (authenticated)
    return (
      <a className="button button-outline login" href="/dashboard">
        Личный кабинет
      </a>
    )
  return (
    <div className="auth-anchor" ref={root}>
      <button
        className="button button-outline login"
        aria-expanded={open}
        aria-controls="auth-menu"
        onClick={() => setOpen(!open)}
      >
        Войти
      </button>
      {open && (
        <section id="auth-menu" className="auth-menu" aria-label="Выбор входа">
          <button
            className="close-control"
            aria-label="Закрыть меню входа"
            onClick={() => setOpen(false)}
          >
            ×
          </button>
          <h3>Войти на платформу</h3>
          <p>Выберите, в каком качестве вы хотите войти</p>
          <div className="role-links">
            {Object.entries(roles).map(([key, [name, description, icon]]) => (
              <a href={`/login?role=${key}`} key={key}>
                <span className="reg-icon">
                  <Glyph symbol={icon} />
                </span>
                <span>
                  <strong>{name}</strong>
                  <small>{description}</small>
                </span>
                <b>›</b>
              </a>
            ))}
          </div>
          <div className="auth-menu-bottom">
            Нет аккаунта? <a href="/register">Зарегистрироваться</a>
          </div>
        </section>
      )}
    </div>
  )
}

function RoleSelector({ form, setForm }) {
  return (
    <fieldset className="role-selector">
      <legend>Выберите роль на платформе</legend>
      <div>
        {Object.entries(roles).map(([value, [title, , icon]]) => (
          <label className={form.role === value ? 'selected' : ''} key={value}>
            <input
              type="radio"
              name="role"
              value={value}
              checked={form.role === value}
              onChange={() =>
                setForm((f) => ({
                  ...f,
                  role: value,
                  confirmed: false,
                }))
              }
            />
            <span>
              <Glyph symbol={icon} />
            </span>
            <strong>{title}</strong>
          </label>
        ))}
      </div>
    </fieldset>
  )
}

function Modal({ children, label, onClose, className = '' }) {
  const dialog = useRef(null)
  useEffect(() => {
    const el = dialog.current
    el.showModal()
    return () => el.close()
  }, [])
  return (
    <dialog
      className={`reg-modal ${className}`}
      ref={dialog}
      aria-label={label}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onClick={(e) => {
        if (e.target === dialog.current) onClose()
      }}
    >
      <div className="reg-modal-inner">{children}</div>
    </dialog>
  )
}
function Support({ onClose, chat, setChat }) {
  const [draft, setDraft] = useState('')
  const bottom = useRef(null)
  useEffect(() => {
    bottom.current?.scrollIntoView({ block: 'nearest' })
  }, [chat])
  function send(e) {
    e.preventDefault()
    if (!draft.trim()) return
    const userMessage = {
      id: crypto.randomUUID(),
      role: 'user',
      text: draft.trim(),
      createdAt: new Date().toISOString(),
    }
    const withUser = { ...chat, messages: [...chat.messages, userMessage] }
    const next = {
      ...withUser,
      messages: [
        ...withUser.messages,
        {
          id: crypto.randomUUID(),
          role: 'support',
          text: 'Поддержка в разработке...',
          createdAt: new Date().toISOString(),
        },
      ],
    }
    setChat(next)
    setDraft('')
  }
  return (
    <Modal label="Чат поддержки" onClose={onClose} className="support-modal">
      <header>
        <span className="reg-icon">
          <Glyph symbol="☏" />
        </span>
        <div>
          <h3>Поддержка ИМЮ.РФ</h3>
          <p>Мы рядом, если нужна помощь</p>
        </div>
        <button
          className="close-control"
          aria-label="Закрыть поддержку"
          onClick={onClose}
        >
          ×
        </button>
      </header>
      <div className="chat-messages" role="log" aria-live="polite">
        {!chat.messages.length && (
          <div className="chat-empty">
            <span>☏</span>
            <h3>Чем можем помочь?</h3>
            <p>Напишите свой вопрос в сообщении ниже.</p>
          </div>
        )}
        {chat.messages.map((m) => (
          <div className={`chat-message ${m.role}`} key={m.id}>
            <small>{m.role === 'user' ? 'Вы' : 'Поддержка'}</small>
            <p>{m.text}</p>
          </div>
        ))}
        <div ref={bottom} />
      </div>
      <form className="chat-compose" onSubmit={send}>
        <input
          autoFocus
          aria-label="Сообщение поддержке"
          placeholder="Напишите сообщение..."
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          maxLength={4000}
        />
        <button
          className="button button-primary"
          disabled={!draft.trim()}
          aria-label="Отправить сообщение"
        >
          ➜
        </button>
      </form>
    </Modal>
  )
}
const emptyForm = {
  role: 'applicant',
  firstName: '',
  lastName: '',
  birthDate: '',
  city: '',
  email: '',
  phone: '',
  emailCode: '',
  phoneCode: '',
  demoVerification: {},
  telegram: '',
  contactMethod: 'email',
  password: '',
  passwordRepeat: '',
  notifications: { email: true, sms: false, telegram: false },
  consentData: false,
  consentRules: false,
  confirmed: false,
}
function Field({
  label,
  name,
  form,
  setForm,
  type = 'text',
  required = true,
  ...props
}) {
  return (
    <label className="reg-field">
      <span>
        {label}
        {required && <em> *</em>}
      </span>
      <input
        name={name}
        type={type}
        value={form[name]}
        required={required}
        onChange={(e) =>
          setForm((f) => ({ ...f, [name]: e.target.value, confirmed: false }))
        }
        {...props}
      />
    </label>
  )
}
function InfoPanel({ step }) {
  const descriptions = [
    [
      'Зачем нужен профиль?',
      'С личным кабинетом вы сможете:',
      [
        ['▤', 'Подавать юридические обращения', 'Удобно и в любое время'],
        [
          '☷',
          'Отслеживать статус обращений',
          'Актуальная информация о рассмотрении',
        ],
        ['⌁', 'Загружать документы', 'Прикреплять файлы к обращениям'],
        ['♧', 'Получать уведомления', 'О новых ответах и важных событиях'],
      ],
    ],
    [
      'Зачем нужны контакты?',
      'Ваши контактные данные позволят:',
      [
        ['♧', 'Получать уведомления', 'О статусе обращений и новых ответах'],
        [
          '☏',
          'Быстро получать ответы',
          'Связаться с вами для уточнения деталей',
        ],
        ['▦', 'Не пропускать важное', 'Напоминания о сроках и событиях'],
        ['➤', 'Выбирать способ связи', 'Email, телефон или Telegram'],
      ],
    ],
    [
      'Всё готово к завершению',
      'Осталось проверить ваши данные:',
      [
        ['♙', 'Личные данные', 'Убедитесь, что имя и город указаны верно'],
        ['✉', 'Контакты', 'Проверьте почту и номер телефона'],
        ['☷', 'Уведомления', 'Выберите удобные для вас каналы'],
        ['✓', 'Завершение', 'После подтверждения вы вернётесь на главную'],
      ],
    ],
  ][step]
  return (
    <aside className="registration-info">
      <section className="info-purple">
        <h3>
          <span>
            <Glyph symbol="♧" />
          </span>
          {descriptions[0]}
        </h3>
        <p>{descriptions[1]}</p>
        {descriptions[2].map(([icon, title, text]) => (
          <div className="info-item" key={title}>
            <span className="reg-icon">
              <Glyph symbol={icon} />
            </span>
            <div>
              <strong>{title}</strong>
              <p>{text}</p>
            </div>
          </div>
        ))}
      </section>
      <section className="info-security">
        <h3>
          <span>
            <Glyph symbol="♢" />
          </span>
          Ваши данные
        </h3>
        <p>
          Проверьте информацию перед завершением регистрации. Изменить её можно
          на любом из предыдущих шагов.
        </p>
        <div className="security-note">
          Пароль должен содержать не менее 8 символов, включая буквы и цифры.
        </div>
      </section>
    </aside>
  )
}
export default function Registration({ login = false }) {
  const [form, setForm] = useState(() => ({
    ...emptyForm,
    notifications: { ...emptyForm.notifications },
    role: roleFromUrl(),
  }))
  const [today] = useState(() => new Date().toLocaleDateString('sv-SE'))
  const [step, setStep] = useState(0)
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [support, setSupport] = useState(false)
  const [chat, setChat] = useState(() => ({
    id: crypto.randomUUID(),
    messages: [],
  }))
  const [success, setSuccess] = useState(false)
  const [busy, setBusy] = useState(false)
  const heading = useRef(null)
  useEffect(() => {
    document.title = `${login ? 'Вход' : 'Регистрация профиля'} — ИМЮ.РФ`
  }, [login])
  useEffect(() => {
    if (!success) return
    const timer = setTimeout(() => location.assign('/dashboard'), 1500)
    return () => clearTimeout(timer)
  }, [success])
  function go(next) {
    setStep(next)
    setError('')
    requestAnimationFrame(() => {
      heading.current?.focus()
      heading.current?.scrollIntoView({ block: 'start', behavior: 'instant' })
    })
  }
  async function next(e) {
    e.preventDefault()
    setError('')
    if (busy) return
    const values =
      step === 0
        ? { ...form, birthDate: new FormData(e.currentTarget).get('birthDate') }
        : form
    if (
      step === 0 &&
      (!values.birthDate || !/^\d{4}-\d{2}-\d{2}$/.test(values.birthDate))
    ) {
      setError('Укажите корректную дату рождения.')
      return
    }
    setForm(values)
    if (
      step === 0 &&
      (!values.firstName.trim() ||
        !values.lastName.trim() ||
        !values.city.trim())
    ) {
      setError('Заполните имя, фамилию и город.')
      return
    }
    if (step === 1) {
      if (values.phone.replace(/\D/g, '').length < 10) {
        setError('Укажите корректный номер телефона.')
        return
      }
      if (
        values.password.length < 8 ||
        !/\p{L}/u.test(values.password) ||
        !/\d/.test(values.password)
      ) {
        setError('Пароль должен содержать минимум 8 символов, буквы и цифры.')
        return
      }
      if (values.password !== values.passwordRepeat) {
        setError('Пароли не совпадают.')
        return
      }
      if (
        (values.contactMethod === 'telegram' ||
          values.notifications.telegram) &&
        !values.telegram.trim()
      ) {
        setError('Укажите Telegram или выберите другой способ связи.')
        return
      }
    }
    if (step >= 1 && !demoContactsVerified(values)) {
      setError('Запросите и введите демо-коды для почты и телефона: 123456.')
      return
    }
    if (step < 2) {
      go(step + 1)
      return
    }
    setBusy(true)
    try {
      const auth = await api('/auth/register', {
        method: 'POST',
        body: {
          first_name: values.firstName,
          last_name: values.lastName,
          birth_date: values.birthDate,
          city: values.city,
          email: values.email,
          phone: values.phone,
          password: values.password,
          role: values.role,
          telegram: values.telegram.trim() || null,
          contact_method: values.contactMethod,
          notifications: values.notifications,
          consent_data: values.consentData,
          consent_rules: values.consentRules,
        },
      })
      saveAuth(auth)
      setSuccess(true)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  async function signIn(e) {
    e.preventDefault()
    if (busy) return
    setBusy(true)
    setError('')
    try {
      const auth = await api('/auth/login', {
        method: 'POST',
        body: { email: form.email, password: form.password },
      })
      saveAuth(auth)
      location.assign('/dashboard')
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  const updateCheck = (key, checked) =>
    setForm((f) => ({
      ...f,
      [key]: checked,
      confirmed: key === 'confirmed' ? checked : false,
    }))
  const isVolunteer = !login && ['volunteer', 'mentor'].includes(form.role)
  const fieldProps = { form, setForm }
  return (
    <div className="registration-layout">
      <aside className="registration-sidebar">
        <a className="registration-brand" href="/">
          <span>
            <Glyph symbol="◇" />
          </span>
          <div>
            <strong>ИМЮ.РФ</strong>
            <small>
              Инициатива
              <br />
              молодых юристов
            </small>
          </div>
        </a>
        <nav aria-label="Личный кабинет">
          <a href="/" className="active">
            ⌂ <span>Главная</span>
          </a>
          <button disabled>
            ▤ <span>Подать обращение</span>
          </button>
          <button disabled>
            ▤ <span>Мои обращения</span>
          </button>
          <button disabled>
            ♙ <span>Профиль</span>
          </button>
        </nav>
        <div className="support-card">
          <span className="reg-icon">
            <Glyph symbol="☏" />
          </span>
          <h3>Нужна помощь?</h3>
          <p>Обратитесь к координатору или в поддержку.</p>
          <button
            className="button button-outline"
            aria-label="Написать в поддержку"
            onClick={() => setSupport(true)}
          >
            Написать <span>➜</span>
          </button>
        </div>
      </aside>
      <div className="registration-workspace">
        <header className="registration-topbar">
          <div className="dashboard-search">
            ⌕{' '}
            <input
              aria-label="Поиск по обращениям"
              placeholder="Поиск по обращениям..."
              disabled
            />
          </div>
          <a className="guest-profile" href="/register">
            <span className="guest-avatar">
              <Glyph symbol="♙" />
            </span>
            <div>
              <strong>Гость</strong>
              <small>Зарегистрируйтесь</small>
            </div>
            <span>⌄</span>
          </a>
        </header>
        <main className="registration-main">
          <h1 ref={heading} tabIndex={-1}>
            {login
              ? 'Войти на платформу'
              : isVolunteer
                ? `Регистрация ${form.role === 'mentor' ? 'наставника' : 'волонтёра'}`
                : 'Регистрация профиля'}
          </h1>
          <p className="registration-lead">
            {isVolunteer
              ? 'Заполните анкету, чтобы присоединиться к команде ИМЮ.РФ и помогать гражданам.'
              : login
                ? 'Войдите в свой аккаунт или создайте новый профиль.'
                : step === 2
                  ? 'Проверьте данные перед завершением регистрации на платформе ИМЮ.РФ.'
                  : 'Создайте профиль, чтобы подавать и отслеживать юридические обращения на платформе ИМЮ.РФ.'}
          </p>
          <div className="registration-columns">
            {isVolunteer ? (
              <VolunteerRegistration
                key={form.role}
                form={form}
                setForm={setForm}
                roleSelector={<RoleSelector form={form} setForm={setForm} />}
              />
            ) : (
              <>
                <section className="registration-form panel">
                  {login ? (
                    <form onSubmit={signIn}>
                      <h3>{roles[form.role][0]}</h3>
                      <div className="reg-fields login-fields">
                        <Field
                          label="Электронная почта"
                          name="email"
                          type="email"
                          autoComplete="email"
                          {...fieldProps}
                        />
                        <Field
                          label="Пароль"
                          name="password"
                          type="password"
                          autoComplete="current-password"
                          {...fieldProps}
                        />
                      </div>
                      {error && (
                        <p className="reg-error" role="alert">
                          {error}
                        </p>
                      )}
                      <button
                        className="button button-primary"
                        type="submit"
                        disabled={busy}
                      >
                        {busy ? 'Входим…' : 'Войти'}
                      </button>
                      <p className="login-register">
                        Нет аккаунта?{' '}
                        <a href={`/register?role=${form.role}`}>
                          Зарегистрироваться
                        </a>
                      </p>
                    </form>
                  ) : (
                    <>
                      <ol className="registration-steps">
                        {[
                          ['Личные данные', 'Основная информация'],
                          ['Контакты', 'Данные для связи'],
                          ['Подтверждение', 'Завершение регистрации'],
                        ].map(([title, caption], i) => (
                          <li
                            className={i <= step ? 'active' : ''}
                            aria-current={i === step ? 'step' : undefined}
                            key={title}
                          >
                            <span>{i < step ? '✓' : i + 1}</span>
                            <div>
                              <strong>{title}</strong>
                              <small>{caption}</small>
                            </div>
                          </li>
                        ))}
                      </ol>
                      <form onSubmit={next}>
                        {step === 0 && (
                          <RoleSelector form={form} setForm={setForm} />
                        )}
                        {step === 0 && (
                          <>
                            <h3 className="field-section-title">
                              Личные данные
                            </h3>
                            <div className="reg-fields">
                              <Field
                                label="Имя"
                                name="firstName"
                                autoComplete="given-name"
                                placeholder="Ваше имя"
                                maxLength={80}
                                {...fieldProps}
                              />
                              <Field
                                label="Фамилия"
                                name="lastName"
                                autoComplete="family-name"
                                placeholder="Ваша фамилия"
                                maxLength={80}
                                {...fieldProps}
                              />
                              <Field
                                label="Дата рождения"
                                name="birthDate"
                                type="date"
                                min="1900-01-01"
                                max={today}
                                autoComplete="bday"
                                {...fieldProps}
                              />
                              <Field
                                label="Город"
                                name="city"
                                autoComplete="address-level2"
                                placeholder="Например, Воронеж"
                                maxLength={100}
                                {...fieldProps}
                              />
                            </div>
                            <div className="registration-hint">
                              <span>✧</span>
                              <p>
                                Начнём с знакомства. На следующем шаге добавим
                                контакты и создадим пароль.
                              </p>
                            </div>
                          </>
                        )}
                        {step === 1 && (
                          <>
                            <h3 className="field-section-title">
                              Контактные данные
                            </h3>
                            <div className="reg-fields">
                              <Field
                                label="Электронная почта"
                                name="email"
                                type="email"
                                autoComplete="email"
                                placeholder="name@example.ru"
                                {...fieldProps}
                              />
                              <Field
                                label="Номер телефона"
                                name="phone"
                                type="tel"
                                autoComplete="tel"
                                placeholder="+7 (999) 123-45-67"
                                {...fieldProps}
                              />
                              <Field
                                label="Telegram (необязательно)"
                                name="telegram"
                                required={false}
                                placeholder="@username"
                                {...fieldProps}
                              />
                              <label className="reg-field">
                                <span>
                                  Предпочтительный способ связи <em>*</em>
                                </span>
                                <select
                                  value={form.contactMethod}
                                  onChange={(e) =>
                                    setForm((f) => ({
                                      ...f,
                                      contactMethod: e.target.value,
                                      confirmed: false,
                                    }))
                                  }
                                >
                                  <option value="email">
                                    Электронная почта
                                  </option>
                                  <option value="phone">Телефон</option>
                                  <option value="telegram">Telegram</option>
                                </select>
                              </label>
                            </div>
                            <DemoVerification form={form} setForm={setForm} />
                            <h3 className="field-section-title">
                              Безопасность
                            </h3>
                            <div className="reg-fields">
                              <Field
                                label="Пароль"
                                name="password"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="new-password"
                                minLength={8}
                                {...fieldProps}
                              />
                              <Field
                                label="Повторите пароль"
                                name="passwordRepeat"
                                type={showPassword ? 'text' : 'password'}
                                autoComplete="new-password"
                                {...fieldProps}
                              />
                            </div>
                            <div className="password-hint">
                              <span>
                                Минимум 8 символов, включая буквы и цифры.
                              </span>
                              <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                              >
                                {showPassword
                                  ? 'Скрыть пароль'
                                  : 'Показать пароль'}
                              </button>
                            </div>
                            <h3 className="field-section-title">Уведомления</h3>
                            <div className="notification-options">
                              {[
                                ['email', 'Email'],
                                ['sms', 'SMS'],
                                ['telegram', 'Telegram'],
                              ].map(([key, label]) => (
                                <label key={key}>
                                  <input
                                    type="checkbox"
                                    checked={form.notifications[key]}
                                    onChange={(e) =>
                                      setForm((f) => ({
                                        ...f,
                                        notifications: {
                                          ...f.notifications,
                                          [key]: e.target.checked,
                                        },
                                        confirmed: false,
                                      }))
                                    }
                                  />
                                  {label}
                                </label>
                              ))}
                            </div>
                            <div className="consent-options">
                              <label>
                                <input
                                  type="checkbox"
                                  required
                                  checked={form.consentData}
                                  onChange={(e) =>
                                    updateCheck('consentData', e.target.checked)
                                  }
                                />
                                <span>
                                  Я согласен(на) на обработку персональных
                                  данных.{' '}
                                  <a
                                    href="/personal-data"
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    Подробнее ↗
                                  </a>
                                </span>
                              </label>
                              <label>
                                <input
                                  type="checkbox"
                                  required
                                  checked={form.consentRules}
                                  onChange={(e) =>
                                    updateCheck(
                                      'consentRules',
                                      e.target.checked,
                                    )
                                  }
                                />
                                <span>
                                  Я принимаю правила использования платформы
                                  ИМЮ.РФ.{' '}
                                  <a
                                    href="/terms"
                                    target="_blank"
                                    rel="noreferrer"
                                  >
                                    Правила ↗
                                  </a>
                                </span>
                              </label>
                            </div>
                          </>
                        )}
                        {step === 2 && (
                          <div className="review-list">
                            {[
                              [
                                'Роль на платформе',
                                roles[form.role][0],
                                0,
                                '♙',
                              ],
                              [
                                'Личные данные',
                                `${form.firstName} ${form.lastName}\n${new Date(form.birthDate + 'T12:00:00').toLocaleDateString('ru-RU')} · ${form.city}`,
                                0,
                                '▣',
                              ],
                              [
                                'Контактные данные',
                                `${form.email}\n${form.phone}${form.telegram ? '\n' + form.telegram : ''}`,
                                1,
                                '☏',
                              ],
                              [
                                'Предпочтительный способ связи',
                                {
                                  email: 'Электронная почта',
                                  phone: 'Телефон',
                                  telegram: 'Telegram',
                                }[form.contactMethod],
                                1,
                                '➤',
                              ],
                              [
                                'Уведомления',
                                Object.entries(form.notifications)
                                  .filter(([, v]) => v)
                                  .map(
                                    ([k]) =>
                                      ({
                                        email: 'Email',
                                        sms: 'SMS',
                                        telegram: 'Telegram',
                                      })[k],
                                  )
                                  .join(', ') || 'Отключены',
                                1,
                                '♧',
                              ],
                              [
                                'Безопасность и согласия',
                                'Пароль задан\nОбработка данных и правила платформы приняты',
                                1,
                                '♢',
                              ],
                            ].map(([title, value, target, icon]) => (
                              <div className="review-row" key={title}>
                                <span className="reg-icon">
                                  <Glyph symbol={icon} />
                                </span>
                                <h3>{title}</h3>
                                <p>{value}</p>
                                <button
                                  type="button"
                                  onClick={() => go(target)}
                                >
                                  ✎ <span>Изменить</span>
                                </button>
                              </div>
                            ))}
                            <label className="final-confirm">
                              <input
                                type="checkbox"
                                required
                                checked={form.confirmed}
                                onChange={(e) =>
                                  updateCheck('confirmed', e.target.checked)
                                }
                              />
                              Я подтверждаю корректность указанных данных и
                              завершаю регистрацию.
                            </label>
                          </div>
                        )}
                        {error && (
                          <p className="reg-error" role="alert">
                            {error}
                          </p>
                        )}
                        <div className="registration-actions">
                          {step > 0 && (
                            <button
                              type="button"
                              className="button button-outline"
                              onClick={() => go(step - 1)}
                            >
                              ← Назад
                            </button>
                          )}
                          <a href={`/login?role=${form.role}`}>
                            Уже есть аккаунт? Войти
                          </a>
                          <button
                            className="button button-primary"
                            type="submit"
                            disabled={busy}
                          >
                            {busy
                              ? 'Сохраняем…'
                              : step === 2
                                ? 'Завершить регистрацию'
                                : 'Продолжить'}{' '}
                            <span>➜</span>
                          </button>
                        </div>
                      </form>
                    </>
                  )}
                </section>
                <InfoPanel step={step} />
              </>
            )}
          </div>
        </main>
      </div>
      {support && (
        <Support
          onClose={() => setSupport(false)}
          chat={chat}
          setChat={setChat}
        />
      )}
      {success && (
        <Modal
          label="Регистрация завершена"
          onClose={() => location.assign('/dashboard')}
          className="success-modal"
        >
          <span className="success-check">✓</span>
          <h2>Регистрация завершена!</h2>
          <p>
            Спасибо! Все шаги успешно пройдены.
            <br />
            Сейчас откроется ваш личный кабинет.
          </p>
          <button
            className="button button-primary"
            onClick={() => location.assign('/dashboard')}
          >
            В личный кабинет <span>➜</span>
          </button>
        </Modal>
      )}
    </div>
  )
}
