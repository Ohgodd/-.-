import { useCallback, useEffect, useRef, useState } from 'react'
import { api, clearToken, getToken } from './api'
import Icon from './CabinetIcon'
import { SelectedAttachments } from './PhotoAttachments'
import { MAX_ATTACHMENT_BYTES } from './attachments'
import './cabinet.css'
import VolunteerApplication from './VolunteerApplication'
import MentorApplication from './MentorApplication'
import {
  VolunteerHome,
  VolunteerWorkList,
  WorkApplicationDetail,
} from './VolunteerWork'

const base = '/dashboard'
const topics = [
  [
    'labor',
    'Трудовое право',
    'Вопросы по трудовым договорам, стажировкам, условиям работы.',
    'case',
  ],
  [
    'consumer',
    'Защита прав потребителей',
    'Возврат товаров, некачественные услуги, споры с продавцами.',
    'people',
  ],
  [
    'documents',
    'Договоры и документы',
    'Проверка и составление юридических документов.',
    'file',
  ],
  [
    'education',
    'Учебные вопросы',
    'Вопросы, связанные с обучением и академическими правами.',
    'cap',
  ],
  [
    'other',
    'Другое',
    'Если ваша тема не подходит под указанные категории.',
    'bank',
  ],
]
const statuses = {
  accepted: ['Принято', 'clock'],
  in_progress: ['В работе', 'clock'],
  awaiting_response: ['Ожидает ответа', 'hourglass'],
  answer_ready: ['Ответ готовится к отправке', 'file'],
  resolved: ['Решено', 'check'],
}
const formatDate = (value) =>
  new Date(value).toLocaleDateString('ru-RU', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
const topicName = (key) => topics.find((t) => t[0] === key)?.[1] || key
function Status({ value }) {
  return (
    <span className={`lk-status ${value}`}>
      <Icon name={statuses[value]?.[1]} />
      {statuses[value]?.[0] || value}
    </span>
  )
}
function Action({
  children,
  href,
  onClick,
  secondary = false,
  disabled = false,
  type = 'button',
}) {
  const className = `lk-button ${secondary ? 'secondary' : ''}`
  return href ? (
    <a className={className} href={href}>
      {children}
    </a>
  ) : (
    <button
      className={className}
      type={type}
      onClick={onClick}
      disabled={disabled}
    >
      {children}
    </button>
  )
}
function ErrorBox({ message }) {
  return message ? (
    <p className="lk-error" role="alert">
      {message}
    </p>
  ) : null
}
function BoxIcon({ name, color = '' }) {
  return (
    <span className={`lk-box-icon ${color}`}>
      <Icon name={name} />
    </span>
  )
}

export default function Cabinet() {
  const [user, setUser] = useState(null)
  const [error, setError] = useState('')
  const [menu, setMenu] = useState(false)
  const [support, setSupport] = useState(false)
  const [stats, setStats] = useState(null)
  const path = location.pathname.replace(/\/$/, '') || base
  const query = new URLSearchParams(location.search).get('q') || ''
  const load = useCallback(() => {
    if (!getToken()) {
      location.replace('/login')
      return
    }
    api('/users/me')
      .then((data) => {
        setUser(data)
        setError('')
      })
      .catch((e) => setError(e.message))
  }, [])
  useEffect(() => {
    load()
    window.addEventListener('focus', load)
    return () => window.removeEventListener('focus', load)
  }, [load])
  useEffect(() => {
    document.title = 'Личный кабинет — ИМЮ.РФ'
    if (user?.role === 'applicant')
      api('/applications/stats')
        .then(setStats)
        .catch((e) => setError(e.message))
  }, [user])
  useEffect(() => {
    if (
      !['volunteer', 'mentor'].includes(user?.role) ||
      (user.role === 'mentor'
        ? user.mentor_profile?.status
        : user.volunteer_profile?.status) !== 'pending'
    )
      return
    const timer = setInterval(load, 60000)
    return () => clearInterval(timer)
  }, [
    user?.role,
    user?.volunteer_profile?.status,
    user?.mentor_profile?.status,
    load,
  ])
  async function logout() {
    try {
      await api('/auth/logout', { method: 'POST' })
      clearToken()
      location.assign('/login')
    } catch (e) {
      setError(e.message)
    }
  }
  if (!user)
    return (
      <main className="cabinet lk-loading">
        <span className="lk-loader" />
        <h1>
          {error ? 'Не удалось открыть кабинет' : 'Загружаем ваш кабинет…'}
        </h1>
        <ErrorBox message={error} />
        {error && <Action onClick={load}>Повторить</Action>}
        <a href="/">На сайт</a>
      </main>
    )
  const isNew = path === `${base}/applications/new`
  const isList = path === `${base}/applications`
  const isProfile = path === `${base}/profile`
  const isNotifications = path === `${base}/notifications`
  const detailId =
    !isNew && path.startsWith(`${base}/applications/`)
      ? path.split('/').pop()
      : null
  const name = `${user.first_name} ${user.last_name.slice(0, 1)}.`
  const activeVolunteer =
    user.role === 'volunteer' && user.volunteer_profile?.status === 'approved'
  return (
    <div className="cabinet">
      <aside className="lk-sidebar">
        <a className="lk-brand" href="/">
          <svg viewBox="0 0 24 24" aria-hidden="true">
            <path d="m2 8 10-5 10 5-10 5ZM5 10v7l7 4 7-4v-7M22 8v8" />
          </svg>
          <span>
            <strong>ИМЮ.РФ</strong>
            <small>
              Инициатива
              <br />
              молодых юристов
            </small>
          </span>
        </a>
        <nav aria-label="Личный кабинет">
          {(['volunteer', 'mentor'].includes(user.role)
            ? activeVolunteer
              ? [
                  [base, 'Главная', 'home', path === base],
                  [
                    `${base}/applications`,
                    'Мои обращения',
                    'files',
                    isList || !!detailId,
                  ],
                  [
                    `${base}/available`,
                    'Доступные обращения',
                    'plus',
                    path === `${base}/available`,
                  ],
                  [
                    `${base}/status`,
                    'Статус заявки',
                    'cap',
                    path === `${base}/status`,
                  ],
                  [`${base}/profile`, 'Профиль', 'user', isProfile],
                ]
              : [
                  [base, 'Статус заявки', 'clock', !isProfile],
                  [`${base}/profile`, 'Профиль', 'user', isProfile],
                ]
            : [
                [base, 'Главная', 'home', path === base],
                [`${base}/applications/new`, 'Подать обращение', 'file', isNew],
                [
                  `${base}/applications`,
                  'Мои обращения',
                  'files',
                  isList || !!detailId,
                ],
                [`${base}/profile`, 'Профиль', 'user', isProfile],
              ]
          ).map(([href, title, icon, active]) => (
            <a
              href={href}
              key={href}
              className={active ? 'active' : ''}
              aria-current={active ? 'page' : undefined}
            >
              <Icon name={icon} />
              <span>{title}</span>
              {title === 'Мои обращения' && stats?.total > 0 && (
                <b>{stats.total}</b>
              )}
            </a>
          ))}
        </nav>
        <section className="lk-support">
          <BoxIcon name="support" />
          <h3>Нужна помощь?</h3>
          <p>
            Обратитесь к координатору
            <br />
            или в поддержку
          </p>
          <Action secondary onClick={() => setSupport(true)}>
            Написать <Icon name="arrow" />
          </Action>
          {support && (
            <p role="status">
              Напишите нам: <a href="mailto:info@имю.рф">info@имю.рф</a>
            </p>
          )}
        </section>
      </aside>
      <div className="lk-workspace">
        <header className="lk-topbar">
          <form className="lk-search" action={`${base}/applications`}>
            <Icon name="search" />
            <input
              aria-label="Поиск по обращениям"
              name="q"
              defaultValue={query}
              placeholder="Поиск по обращениям…"
              maxLength={100}
            />
            <button type="submit" aria-label="Найти обращения">
              <Icon name="arrow" />
            </button>
          </form>
          <a
            href={`${base}/notifications`}
            className="lk-notification-button"
            aria-label="Уведомления"
          >
            <Icon name="bell" />
          </a>
          <div className="lk-account">
            <button
              onClick={() => setMenu(!menu)}
              aria-expanded={menu}
              aria-label="Меню профиля"
            >
              <span className="lk-avatar">
                {user.first_name.slice(0, 1)}
                {user.last_name.slice(0, 1)}
              </span>
              <span>
                <strong>{name}</strong>
                <small>
                  {user.role === 'applicant'
                    ? 'Заявитель'
                    : user.role === 'volunteer'
                      ? 'Волонтёр'
                      : 'Наставник'}
                </small>
              </span>
              <Icon name="chevron" />
            </button>
            {menu && (
              <div className="lk-account-menu">
                <a href={`${base}/profile`}>Мой профиль</a>
                <a href="/">На сайт</a>
                <button onClick={logout}>
                  <Icon name="logout" />
                  Выйти
                </button>
              </div>
            )}
          </div>
        </header>
        <main className="lk-main">
          <ErrorBox message={error} />
          {user.role === 'volunteer' ? (
            isProfile ? (
              <Profile user={user} onSaved={setUser} />
            ) : activeVolunteer && detailId ? (
              <WorkApplicationDetail id={detailId} user={user} />
            ) : activeVolunteer &&
              (isList || isNotifications || path === `${base}/available`) ? (
              <VolunteerWorkList
                available={path === `${base}/available`}
                query={query}
              />
            ) : activeVolunteer && path === base ? (
              <VolunteerHome user={user} />
            ) : (
              <VolunteerApplication user={user} />
            )
          ) : user.role === 'mentor' ? (
            isProfile ? (
              <Profile user={user} onSaved={setUser} />
            ) : (
              <MentorApplication user={user} />
            )
          ) : user.role !== 'applicant' ? (
            <section className="lk-construction lk-card">
              <BoxIcon name="cap" />
              <h1>Сайт в работе</h1>
              <p>
                Личный кабинет{' '}
                {user.role === 'volunteer' ? 'волонтёра' : 'наставника'} пока
                готовится.
              </p>
              <Action href="/">
                На главную сайта <Icon name="arrow" />
              </Action>
            </section>
          ) : isNew ? (
            <NewApplication
              user={user}
              onSubmitted={() => api('/applications/stats').then(setStats)}
            />
          ) : isProfile ? (
            <Profile user={user} onSaved={setUser} />
          ) : detailId ? (
            <WorkApplicationDetail id={detailId} user={user} />
          ) : isList ? (
            <ApplicationList query={query} />
          ) : isNotifications ? (
            <NotificationsPage />
          ) : path === base ? (
            <Dashboard user={user} stats={stats} />
          ) : (
            <section className="lk-empty lk-card">
              <h1>Страница не найдена</h1>
              <Action href={base}>На главную кабинета</Action>
            </section>
          )}
        </main>
      </div>
    </div>
  )
}

function ApplicationRows({ items }) {
  return (
    <div className="lk-application-rows">
      {items.map((item) => (
        <article className="lk-application-row lk-card" key={item.id}>
          <BoxIcon name="file" color={item.status} />
          <div className="lk-application-summary">
            <h3>{item.title}</h3>
            <p>
              {formatDate(item.submitted_at)}{' '}
              <span className="lk-number">· № {item.number}</span>
            </p>
            <p className="lk-excerpt">{item.description}</p>
          </div>
          <Status value={item.status} />
          <Action href={`${base}/applications/${item.id}`} secondary>
            Подробнее <Icon name="arrow" />
          </Action>
        </article>
      ))}
    </div>
  )
}

function Dashboard({ user, stats }) {
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api('/applications?limit=3')
      .then((data) => setItems(data.items))
      .catch((e) => setError(e.message))
  }, [])
  return (
    <>
      <div className="lk-dashboard-top">
        <div>
          <section className="lk-welcome">
            <div>
              <h1>Добрый день, {user.first_name}!</h1>
              <p>
                Здесь вы можете отслеживать статусы ваших обращений
                <br className="lk-desktop" /> и получать ответы от наших
                специалистов.
              </p>
            </div>
            <div className="lk-welcome-art">
              <Icon name="file" />
            </div>
          </section>
          <div className="lk-stats">
            {[
              ['Всего обращений', stats?.total, 'file', ''],
              [
                'В работе',
                stats
                  ? stats.accepted +
                    stats.in_progress +
                    (stats.answer_ready || 0)
                  : null,
                'clock',
                'in_progress',
              ],
              [
                'Ожидают ответа',
                stats?.awaiting_response,
                'hourglass',
                'awaiting_response',
              ],
              ['Решено', stats?.resolved, 'check', 'resolved'],
            ].map(([title, count, icon, color]) => (
              <div className="lk-stat lk-card" key={title}>
                <BoxIcon name={icon} color={color} />
                <div>
                  <p>{title}</p>
                  <strong className={color}>{count ?? '—'}</strong>
                </div>
              </div>
            ))}
          </div>
        </div>
        <aside>
          <Action href={`${base}/applications/new`}>
            <Icon name="plus" />
            Создать новое обращение <Icon name="arrow" />
          </Action>
          <div className="lk-info">
            <BoxIcon name="file" />
            <h3>Текущий статус</h3>
            <p>
              {stats?.total
                ? `У вас ${stats.accepted + stats.in_progress + stats.awaiting_response} обращений на рассмотрении или в ожидании ответа. Все подробности доступны в вашем кабинете.`
                : 'Вы пока не подавали обращений. Опишите свой вопрос — мы поможем разобраться в ситуации.'}
            </p>
          </div>
        </aside>
      </div>
      <div className="lk-section-heading">
        <h2>Последние обращения</h2>
        <a href={`${base}/applications`}>
          Все обращения <Icon name="arrow" />
        </a>
      </div>
      <ErrorBox message={error} />
      {items === null ? (
        <p className="lk-muted">
          {error ? 'Список не загружен.' : 'Загружаем обращения…'}
        </p>
      ) : items.length ? (
        <ApplicationRows items={items} />
      ) : (
        <div className="lk-empty lk-card">
          <BoxIcon name="files" />
          <h3>Ваше первое обращение</h3>
          <p>Выберите тему и расскажите, какая помощь вам нужна.</p>
          <Action href={`${base}/applications/new`}>
            Подать обращение <Icon name="arrow" />
          </Action>
        </div>
      )}
      <div className="lk-section-heading">
        <h2>
          <Icon name="bell" />
          Уведомления
        </h2>
        <a href={`${base}/notifications`}>
          Все уведомления <Icon name="arrow" />
        </a>
      </div>
      <NoticeRows items={items || []} />
    </>
  )
}

function NoticeRows({ items }) {
  return items.length ? (
    <div className="lk-notice-list lk-card">
      {items.map((item) => (
        <a
          href={`${base}/applications/${item.id}`}
          className="lk-notice-row"
          key={item.id}
        >
          <span className={`lk-notice-dot ${item.status}`} />
          <p>
            {item.status === 'resolved'
              ? 'Получен ответ по обращению'
              : item.status === 'awaiting_response'
                ? 'Нужно уточнение по обращению'
                : 'Обращение'}{' '}
            «{item.title}».{' '}
            <span>
              Текущий статус: {statuses[item.status][0].toLowerCase()}.
            </span>
          </p>
          <time dateTime={item.updated_at}>{formatDate(item.updated_at)}</time>
          <Icon name="arrow" />
        </a>
      ))}
    </div>
  ) : (
    <div className="lk-notifications lk-card">
      <Icon name="bell" />
      <p>
        Новых уведомлений пока нет. Здесь появится информация о ходе
        рассмотрения ваших обращений.
      </p>
    </div>
  )
}

function NotificationsPage() {
  const [items, setItems] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api('/applications?limit=100')
      .then((data) => setItems(data.items))
      .catch((e) => setError(e.message))
  }, [])
  return (
    <section>
      <h1>Уведомления</h1>
      <p className="lk-lead">
        Регистрация и текущие статусы последних 100 обращений.
      </p>
      <div className="lk-notice-page">
        <ErrorBox message={error} />
        {items ? (
          <NoticeRows items={items} />
        ) : (
          !error && <p className="lk-muted">Загружаем уведомления…</p>
        )}
      </div>
    </section>
  )
}

function ApplicationList({ query }) {
  const [status, setStatus] = useState('')
  const [page, setPage] = useState(0)
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({
      q: query,
      limit: '10',
      offset: String(page * 10),
    })
    if (status) params.set('status', status)
    api(`/applications?${params}`, { signal: controller.signal })
      .then((data) => {
        setData(data)
        setError('')
      })
      .catch((e) => {
        if (!controller.signal.aborted) setError(e.message)
      })
    return () => controller.abort()
  }, [status, page, query])
  return (
    <section>
      <h1>Мои обращения</h1>
      <p className="lk-lead">
        Все ваши вопросы и история обращений в одном месте.
      </p>
      <div className="lk-list-toolbar">
        <label>
          Статус{' '}
          <select
            value={status}
            onChange={(e) => {
              setStatus(e.target.value)
              setPage(0)
            }}
          >
            <option value="">Все обращения</option>
            {Object.entries(statuses).map(([key, [title]]) => (
              <option value={key} key={key}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <Action href={`${base}/applications/new`}>
          <Icon name="plus" />
          Новое обращение
        </Action>
      </div>
      {query && (
        <p className="lk-search-result">
          Результаты поиска: «{query}»{' '}
          <a href={`${base}/applications`}>Сбросить</a>
        </p>
      )}
      <ErrorBox message={error} />
      {data ? (
        data.items.length ? (
          <>
            <ApplicationRows items={data.items} />
            <div className="lk-pagination">
              <span>Всего: {data.total}</span>
              <Action
                secondary
                disabled={page === 0}
                onClick={() => setPage(page - 1)}
              >
                ← Назад
              </Action>
              <span>{page + 1}</span>
              <Action
                secondary
                disabled={(page + 1) * 10 >= data.total}
                onClick={() => setPage(page + 1)}
              >
                Далее →
              </Action>
            </div>
          </>
        ) : (
          <div className="lk-empty lk-card">
            <BoxIcon name="search" />
            <h2>
              {query || status ? 'Обращений не найдено' : 'Обращений пока нет'}
            </h2>
            <p>
              {query || status
                ? 'Попробуйте изменить запрос или выбрать другой статус.'
                : 'Подайте первое обращение, чтобы получить помощь.'}
            </p>
          </div>
        )
      ) : (
        !error && <p className="lk-muted">Загружаем обращения…</p>
      )}
    </section>
  )
}

function NewApplication({ user, onSubmitted }) {
  const [step, setStep] = useState(0)
  const [form, setForm] = useState({
    topic: 'labor',
    title: '',
    description: '',
    actions_taken: '',
    consent_data: false,
  })
  const [files, setFiles] = useState([])
  const [uploadQuota, setUploadQuota] = useState(null)
  const [quotaError, setQuotaError] = useState('')
  const refreshQuota = useCallback(() => {
    api('/applications/upload-quota')
      .then((quota) => {
        setUploadQuota(quota)
        setQuotaError('')
      })
      .catch((error) => {
        setUploadQuota(null)
        setQuotaError(error.message)
      })
  }, [])
  useEffect(() => {
    if (step !== 1) return
    refreshQuota()
    const timer = setInterval(refreshQuota, 30000)
    return () => clearInterval(timer)
  }, [step, refreshQuota])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const [help, setHelp] = useState(false)
  const [dragging, setDragging] = useState(false)
  const heading = useRef(null)
  const fileInput = useRef(null)
  const selected = topics.find((t) => t[0] === form.topic)
  const update = (e) =>
    setForm((f) => ({
      ...f,
      [e.target.name]:
        e.target.type === 'checkbox' ? e.target.checked : e.target.value,
    }))
  function go(next) {
    setError('')
    setStep(next)
    requestAnimationFrame(() => {
      heading.current?.focus()
      window.scrollTo({ top: 0, behavior: 'instant' })
    })
  }
  function addFiles(incoming) {
    if (!uploadQuota?.uploads_allowed) {
      setError(
        quotaError ||
          'Загрузка файлов недоступна. Можно отправить обращение без вложений.',
      )
      return
    }
    const next = [...files, ...Array.from(incoming)]
    if (next.length > 5) {
      setError('Можно приложить не более 5 файлов.')
      return
    }
    if (
      next.reduce((sum, file) => sum + file.size, 0) >
      uploadQuota.remaining_bytes
    ) {
      setError(
        'Для выбранных файлов недостаточно места. Уменьшите количество или размер вложений.',
      )
      return
    }
    if (
      next.some(
        (file) =>
          !/\.(pdf|doc|docx|jpe?g|png)$/i.test(file.name) ||
          file.size > MAX_ATTACHMENT_BYTES ||
          file.size === 0,
      )
    ) {
      setError(
        'Выберите PDF, DOC, DOCX, JPG, JPEG или PNG от 1 байта до 5 МБ каждый.',
      )
      return
    }
    setError('')
    setFiles(next)
  }
  async function next(e) {
    e.preventDefault()
    if (busy) return
    setError('')
    if (step === 1 && (!form.title.trim() || !form.description.trim())) {
      setError('Заполните заголовок и описание ситуации.')
      return
    }
    if (step < 2) {
      go(step + 1)
      return
    }
    setBusy(true)
    try {
      const body = new FormData()
      body.append('payload', JSON.stringify(form))
      files.forEach((file) => body.append('files', file))
      const application = await api('/applications', { method: 'POST', body })
      setResult(application)
      setFiles([])
      go(3)
      onSubmitted()?.catch(() => {})
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section>
      <a className="lk-back" href={base}>
        <Icon name="back" />
        Назад на главную
      </a>
      <h1 ref={heading} tabIndex={-1}>
        Новое обращение
      </h1>
      <p className="lk-lead">
        {step === 1
          ? 'Подробно опишите вашу ситуацию. Чем больше деталей, тем точнее будет консультация.'
          : 'Заполните форму, чтобы получить консультацию или помощь по вашему вопросу.'}
      </p>
      <div className="lk-form-columns">
        <div>
          <ol className="lk-steps">
            {['Выбор темы', 'Описание', 'Проверка', 'Отправка'].map(
              (title, i) => (
                <li
                  className={i <= step ? 'active' : ''}
                  aria-current={i === step ? 'step' : undefined}
                  key={title}
                >
                  <span>{i < step ? <Icon name="check" /> : i + 1}</span>
                  <strong>{title}</strong>
                </li>
              ),
            )}
          </ol>
          {step < 3 ? (
            <form className="lk-card lk-form" onSubmit={next}>
              {step === 0 && (
                <>
                  <div className="lk-form-title">
                    <h2>1. Выберите тему обращения</h2>
                    <button
                      type="button"
                      className="lk-text-button"
                      onClick={() => setHelp(!help)}
                    >
                      <Icon name="info" />
                      Как выбрать тему?
                    </button>
                  </div>
                  <p>
                    Это поможет нам быстрее направить ваше обращение
                    специалисту.
                  </p>
                  {help && (
                    <div className="lk-inline-note" role="status">
                      Выберите наиболее близкую тему. Если сомневаетесь,
                      выберите «Другое» и подробно опишите ситуацию.
                    </div>
                  )}
                  <fieldset className="lk-topic-options">
                    <legend className="lk-sr-only">Тема обращения</legend>
                    {topics.map(([value, title, description, icon]) => (
                      <label
                        className={form.topic === value ? 'selected' : ''}
                        key={value}
                      >
                        <input
                          type="radio"
                          name="topic"
                          value={value}
                          checked={form.topic === value}
                          onChange={update}
                        />
                        <BoxIcon name={icon} />
                        <span>
                          <strong>{title}</strong>
                          <small>{description}</small>
                        </span>
                      </label>
                    ))}
                  </fieldset>
                </>
              )}
              {step === 1 && (
                <>
                  <h2>2. Опишите ваш вопрос</h2>
                  <p>
                    Расскажите о ситуации как можно подробнее. Это поможет
                    специалисту быстрее разобраться.
                  </p>
                  <label className="lk-field">
                    <span>
                      Краткий заголовок обращения <em>*</em>
                    </span>
                    <input
                      name="title"
                      value={form.title}
                      onChange={update}
                      maxLength={100}
                      required
                      placeholder="Например: Проблема с выплатой заработной платы"
                    />
                    <small>{form.title.length}/100</small>
                  </label>
                  <label className="lk-field">
                    <span>
                      Подробное описание ситуации <em>*</em>
                    </span>
                    <textarea
                      name="description"
                      value={form.description}
                      onChange={update}
                      maxLength={2000}
                      required
                      rows={5}
                      placeholder="Опишите, что произошло, когда это случилось, кто участвовал, какие документы есть и какой результат вы хотите получить."
                    />
                    <small>{form.description.length}/2000</small>
                  </label>
                  <label className="lk-field">
                    <span>Что вы уже предпринимали?</span>
                    <textarea
                      name="actions_taken"
                      value={form.actions_taken}
                      onChange={update}
                      maxLength={500}
                      rows={3}
                      placeholder="Укажите, какие действия вы уже предпринимали для решения вопроса (например, обращались к работодателю, направляли претензию и т. д.)."
                    />
                    <small>{form.actions_taken.length}/500</small>
                  </label>
                  <h3 className="lk-upload-title">
                    Приложить документы и фотографии{' '}
                    <span>(необязательно)</span>
                  </h3>
                  <p>
                    Вы можете прикрепить файлы, которые относятся к вашему
                    вопросу.
                  </p>
                  <div
                    className={`lk-dropzone ${dragging ? 'dragging' : ''} ${!uploadQuota?.uploads_allowed || busy ? 'unavailable' : ''}`}
                    aria-disabled={!uploadQuota?.uploads_allowed || busy}
                    onDragOver={(e) => {
                      e.preventDefault()
                      setDragging(true)
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault()
                      setDragging(false)
                      addFiles(e.dataTransfer.files)
                    }}
                  >
                    <label>
                      <input
                        ref={fileInput}
                        type="file"
                        disabled={busy || !uploadQuota?.uploads_allowed}
                        multiple
                        accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
                        className="lk-sr-only"
                        onChange={(e) => {
                          addFiles(e.target.files)
                          e.target.value = ''
                        }}
                      />
                      <Icon name="upload" />
                      <span>
                        Перетащите файлы сюда или <b>выберите на компьютере</b>
                      </span>
                      <span className="lk-file-types">
                        {['PDF', 'DOC', 'DOCX', 'JPG', 'PNG'].map((t) => (
                          <b key={t}>{t}</b>
                        ))}
                      </span>
                    </label>
                    <small>
                      До 5 файлов: PDF, DOC, DOCX, JPG, JPEG, PNG. Размер одного
                      файла — до 5 МБ.
                    </small>
                  </div>
                  {(!uploadQuota?.uploads_allowed || quotaError) && (
                    <div className="lk-upload-quota" role="status">
                      <Icon name="info" />
                      <span>
                        {quotaError
                          ? 'Не удалось проверить доступность загрузки. Можно отправить обращение без вложений.'
                          : uploadQuota
                            ? 'Лимит хранения исчерпан. Загрузка новых файлов временно недоступна; обращение можно отправить без вложений.'
                            : 'Проверяем доступность загрузки файлов…'}
                      </span>
                      {(quotaError || uploadQuota) && (
                        <button type="button" onClick={refreshQuota}>
                          Проверить снова
                        </button>
                      )}
                    </div>
                  )}
                  {files.length > 0 && (
                    <SelectedAttachments
                      files={files}
                      onRemove={(index) =>
                        setFiles((current) =>
                          current.filter((_, i) => i !== index),
                        )
                      }
                    />
                  )}
                  <label className="lk-consent">
                    <input
                      type="checkbox"
                      name="consent_data"
                      checked={form.consent_data}
                      onChange={update}
                      required
                    />
                    <span>
                      Я даю согласие на{' '}
                      <a href="/personal-data" target="_blank" rel="noreferrer">
                        обработку моих персональных данных
                      </a>{' '}
                      в целях рассмотрения обращения. <em>*</em>
                    </span>
                  </label>
                </>
              )}
              {step === 2 && (
                <>
                  <h2>3. Проверьте данные обращения</h2>
                  <p>
                    Убедитесь, что вся информация указана верно. При
                    необходимости вы можете вернуться и изменить её.
                  </p>
                  <div className="lk-review">
                    {[
                      [
                        'Тема обращения',
                        <>
                          <strong>{selected[1]}</strong>
                          <p>{selected[2]}</p>
                        </>,
                        selected[3],
                        0,
                      ],
                      [
                        'Описание обращения',
                        <>
                          <strong>{form.title}</strong>
                          <p>{form.description}</p>
                          {form.actions_taken && (
                            <p>
                              <b>Что уже предпринято:</b>
                              <br />
                              {form.actions_taken}
                            </p>
                          )}
                        </>,
                        'file',
                        1,
                      ],
                      [
                        'Прикреплённые файлы',
                        files.length ? (
                          <SelectedAttachments
                            key="attachment-previews"
                            files={files}
                          />
                        ) : (
                          <p key="empty-files">Файлы не прикреплены</p>
                        ),
                        'clip',
                        1,
                      ],
                      [
                        'Ваши контактные данные',
                        <>
                          <strong>
                            {user.first_name} {user.last_name}
                          </strong>
                          <p>
                            {user.email}
                            <br />
                            {user.phone}
                          </p>
                        </>,
                        'user',
                        null,
                      ],
                    ].map(([title, content, icon, target]) => (
                      <div className="lk-review-row" key={title}>
                        <BoxIcon name={icon} />
                        <div>
                          <h3>{title}</h3>
                          <div>{content}</div>
                        </div>
                        {target !== null ? (
                          <button
                            type="button"
                            className="lk-text-button"
                            disabled={busy}
                            onClick={() => go(target)}
                          >
                            Изменить <Icon name="edit" />
                          </button>
                        ) : (
                          <a
                            className="lk-text-button"
                            href={`${base}/profile`}
                            target="_blank"
                            rel="noreferrer"
                          >
                            Профиль <Icon name="edit" />
                          </a>
                        )}
                      </div>
                    ))}
                  </div>
                </>
              )}
              <ErrorBox message={error} />
              <div className="lk-form-actions">
                <Action
                  secondary
                  href={step === 0 ? base : undefined}
                  disabled={busy}
                  onClick={() => go(step - 1)}
                >
                  {step === 0 ? 'Отмена' : 'Назад'}
                </Action>
                <Action type="submit" disabled={busy}>
                  {busy
                    ? 'Отправляем…'
                    : step === 2
                      ? 'Подтвердить и отправить'
                      : 'Продолжить'}
                  <Icon name="arrow" />
                </Action>
              </div>
            </form>
          ) : (
            <section className="lk-card lk-success">
              <div className="lk-success-check">
                <Icon name="check" />
              </div>
              <h2>Обращение отправлено</h2>
              <p>
                Ваше обращение успешно отправлено.
                <br />
                Мы зарегистрировали заявку и скоро передадим её специалисту.
              </p>
              <div className="lk-success-meta">
                {[
                  ['Номер обращения', `№ ${result.number}`, 'file'],
                  [
                    'Статус',
                    <Status key="status" value={result.status} />,
                    'clock',
                  ],
                  [
                    'Дата отправки',
                    formatDate(result.submitted_at),
                    'calendar',
                  ],
                  ['Тема', topicName(result.topic), 'case'],
                  ['Рассмотрение', 'Ответ появится в личном кабинете', 'clock'],
                ].map(([title, value, icon]) => (
                  <div key={title}>
                    <BoxIcon name={icon} />
                    <span>
                      <small>{title}</small>
                      <strong>{value}</strong>
                    </span>
                  </div>
                ))}
              </div>
              <div className="lk-next">
                <h3>Что дальше</h3>
                <ol>
                  {[
                    [
                      'Обращение зарегистрировано',
                      'Мы приняли вашу заявку и присвоили ей номер.',
                    ],
                    [
                      'Назначение консультанта',
                      'Обращение будет передано профильному специалисту.',
                    ],
                    [
                      'Ответ в личном кабинете',
                      'Вы сможете следить за ходом рассмотрения в кабинете.',
                    ],
                  ].map(([title, text], i) => (
                    <li key={title}>
                      <b>{i + 1}</b>
                      <div>
                        <strong>{title}</strong>
                        <p>{text}</p>
                      </div>
                    </li>
                  ))}
                </ol>
              </div>
              <div className="lk-success-actions">
                <Action href={`${base}/applications`}>
                  Перейти к моим обращениям <Icon name="arrow" />
                </Action>
                <Action secondary href={base}>
                  На главную
                </Action>
                <button
                  className="lk-text-button"
                  onClick={() => {
                    setResult(null)
                    setForm({
                      topic: 'labor',
                      title: '',
                      description: '',
                      actions_taken: '',
                      consent_data: false,
                    })
                    go(0)
                  }}
                >
                  Создать ещё одно обращение
                </button>
              </div>
            </section>
          )}
        </div>
        <aside className="lk-side-notes">
          <div className="lk-info">
            <BoxIcon name="info" />
            <h3>
              {step === 1
                ? 'Как лучше описать ситуацию'
                : step === 0
                  ? 'Важно знать'
                  : 'Важно'}
            </h3>
            {step === 0 ? (
              <p>
                Заполняйте обращение максимально подробно, чтобы мы могли
                быстрее и точнее помочь вам.
              </p>
            ) : step === 1 ? (
              <>
                <p>
                  Чем подробнее вы опишете ваш вопрос, тем быстрее и точнее мы
                  сможем помочь. Рекомендуем указать:
                </p>
                <ul>
                  <li>Что произошло и когда</li>
                  <li>Кто участвовал в ситуации</li>
                  <li>Какие документы у вас есть</li>
                  <li>Какой результат вы хотите получить</li>
                </ul>
              </>
            ) : step === 2 ? (
              <p>
                Внимательно проверьте все данные перед отправкой. После отправки
                изменить их будет нельзя.
              </p>
            ) : (
              <p>
                Вы можете отслеживать статус обращения в вашем личном кабинете.
              </p>
            )}
          </div>
          {step < 2 && (
            <div className="lk-side-card">
              <h3>
                {step === 0 ? 'Примеры тем обращений' : 'Что можно приложить'}
              </h3>
              <ul>
                {(step === 0
                  ? [
                      'Консультация по трудовому договору',
                      'Проверка договора перед подписанием',
                      'Возврат денежных средств за товар',
                      'Вопрос по условиям стажировки',
                      'Составление заявления',
                    ]
                  : [
                      'Трудовой договор',
                      'Чеки, квитанции, платёжные документы',
                      'Заявления, претензии',
                      'Переписку (email, мессенджеры)',
                    ]
                ).map((text) => (
                  <li key={text}>{text}</li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </section>
  )
}

function Profile({ user, onSaved }) {
  const [form, setForm] = useState({
    first_name: user.first_name,
    last_name: user.last_name,
    city: user.city,
    telegram: user.telegram || '',
    contact_method: user.contact_method,
    notifications: { ...user.notifications },
  })
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)
  const [busy, setBusy] = useState(false)
  async function submit(e) {
    e.preventDefault()
    setBusy(true)
    setError('')
    setSaved(false)
    try {
      const result = await api('/users/me', {
        method: 'PATCH',
        body: { ...form, telegram: form.telegram.trim() || null },
      })
      onSaved(result)
      setSaved(true)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section>
      <h1>Мой профиль</h1>
      <p className="lk-lead">Личные данные и удобные способы связи.</p>
      <form className="lk-card lk-profile" onSubmit={submit}>
        <h2>Личные данные</h2>
        <div className="lk-profile-fields">
          {[
            ['first_name', 'Имя', 80],
            ['last_name', 'Фамилия', 80],
            ['city', 'Город', 100],
            ['telegram', 'Telegram', 64],
          ].map(([key, title, max]) => (
            <label className="lk-field" key={key}>
              <span>{title}</span>
              <input
                value={form[key]}
                onChange={(e) => {
                  setForm((f) => ({ ...f, [key]: e.target.value }))
                  setSaved(false)
                }}
                required={key !== 'telegram'}
                maxLength={max}
              />
            </label>
          ))}
          <label className="lk-field">
            <span>Email</span>
            <input value={user.email} readOnly />
          </label>
          <label className="lk-field">
            <span>Телефон</span>
            <input value={user.phone} readOnly />
          </label>
          <label className="lk-field">
            <span>Предпочтительный способ связи</span>
            <select
              value={form.contact_method}
              onChange={(e) =>
                setForm((f) => ({ ...f, contact_method: e.target.value }))
              }
            >
              <option value="email">Электронная почта</option>
              <option value="phone">Телефон</option>
              <option value="telegram">Telegram</option>
            </select>
          </label>
        </div>
        <h3>Уведомления</h3>
        <div className="lk-profile-notifications">
          {[
            ['email', 'Email'],
            ['sms', 'SMS'],
            ['telegram', 'Telegram'],
          ].map(([key, title]) => (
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
                  }))
                }
              />
              {title}
            </label>
          ))}
        </div>
        <ErrorBox message={error} />
        {saved && (
          <p className="lk-saved" role="status">
            Изменения сохранены
          </p>
        )}
        <Action type="submit" disabled={busy}>
          {busy ? 'Сохраняем…' : 'Сохранить изменения'}
          <Icon name="check" />
        </Action>
      </form>
    </section>
  )
}
