import { useCallback, useEffect, useRef, useState } from 'react'
import { api } from './api'
import Icon from './CabinetIcon'
import ApplicationConversation, {
  ApplicationFiles,
  WorkFileInput,
} from './ApplicationConversation'
import { workStatuses, workTopics, workDate } from './work-options'
import './volunteer-work.css'

const base = '/dashboard'
export function WorkStatus({ value }) {
  return (
    <span className={`lk-status ${value}`}>
      <Icon name={workStatuses[value]?.[1]} />
      {workStatuses[value]?.[0] || value}
    </span>
  )
}
function Failure({ error }) {
  return error ? (
    <p className="lk-error" role="alert">
      {error}
    </p>
  ) : null
}

export function VolunteerHome({ user }) {
  const [stats, setStats] = useState(null)
  const [items, setItems] = useState([])
  const [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    async function load() {
      try {
        const [summary, listing] = await Promise.all([
          api('/volunteer/applications/stats'),
          api('/volunteer/applications?limit=5'),
        ])
        if (alive) {
          setStats(summary)
          setItems(listing.items)
          setError('')
        }
      } catch (e) {
        if (alive) setError(e.message)
      }
    }
    load()
    const timer = setInterval(() => {
      if (!document.hidden) load()
    }, 30000)
    return () => {
      alive = false
      clearInterval(timer)
    }
  }, [])
  return (
    <>
      <div className="work-home-heading">
        <section className="lk-welcome">
          <div>
            <small>ЛИЧНЫЙ КАБИНЕТ ВОЛОНТЁРА</small>
            <h1>
              Добро пожаловать, <span>{user.first_name}!</span>
            </h1>
            <p>
              Помогайте людям: выбирайте обращения, уточняйте детали и готовьте
              ответы.
            </p>
            <a className="lk-button" href={`${base}/available`}>
              Выбрать обращение
              <Icon name="arrow" />
            </a>
          </div>
          <div className="work-welcome-symbol">
            <Icon name="scales" />
          </div>
        </section>
        <aside className="lk-card work-active-card">
          <span className="work-active">Активный волонтёр</span>
          <Icon name="cap" />
          <h2>
            {user.volunteer_profile?.details?.institution || 'Команда ИМЮ.РФ'}
          </h2>
          <p>
            {user.volunteer_profile?.details?.course
              ? `Курс: ${user.volunteer_profile.details.course === 'graduate' ? 'выпускник' : user.volunteer_profile.details.course}`
              : 'Юридическая помощь гражданам'}
          </p>
          <a href={`${base}/status`}>
            Моя заявка и статус
            <Icon name="arrow" />
          </a>
        </aside>
      </div>
      <Failure error={error} />
      <div className="work-stats">
        {[
          ['Мои обращения', stats?.total, 'files'],
          [
            'В работе',
            stats ? stats.in_progress + stats.awaiting_response : null,
            'clock',
          ],
          ['Ответ готов', stats?.answer_ready, 'file'],
          ['Завершено', stats?.resolved, 'check'],
        ].map(([label, count, icon]) => (
          <a className="lk-card" href={`${base}/applications`} key={label}>
            <span className="lk-box-icon">
              <Icon name={icon} />
            </span>
            <div>
              <strong>{count ?? '—'}</strong>
              <small>{label}</small>
            </div>
          </a>
        ))}
      </div>
      <section className="lk-card work-home-list">
        <div className="lk-section-heading">
          <h2>Мои обращения</h2>
          <a href={`${base}/applications`}>
            Все обращения
            <Icon name="arrow" />
          </a>
        </div>
        <WorkRows items={items} />
        <EmptyWork count={items.length} />
        <div className="work-pool-note">
          <Icon name="plus" />
          <p>
            Доступно новых обращений: <strong>{stats?.available ?? '—'}</strong>
          </p>
          <a href={`${base}/available`}>
            Посмотреть очередь
            <Icon name="arrow" />
          </a>
        </div>
      </section>
    </>
  )
}

function EmptyWork({ count, available }) {
  return (
    !count && (
      <div className="work-empty">
        <Icon name={available ? 'files' : 'file'} />
        <h3>
          {available
            ? 'Свободных обращений пока нет'
            : 'У вас пока нет обращений'}
        </h3>
        <p>
          {available
            ? 'Новые заявления появятся здесь после отправки заявителями.'
            : 'Выберите обращение из общей очереди и возьмите его в работу.'}
        </p>
        {!available && (
          <a className="lk-button" href={`${base}/available`}>
            Выбрать обращение
            <Icon name="arrow" />
          </a>
        )}
      </div>
    )
  )
}
function WorkRows({ items, available }) {
  return (
    <div className="work-rows">
      {items.map((item) => (
        <article className="work-row" key={item.id}>
          <span className="lk-box-icon">
            <Icon name="file" />
          </span>
          <div className="work-row-main">
            <small>№ {item.number}</small>
            <h3>
              <a href={`${base}/applications/${item.id}`}>{item.title}</a>
            </h3>
            <p>{workTopics[item.topic]}</p>
          </div>
          <div className="work-row-status">
            <WorkStatus value={item.status} />
            <time>{workDate(item.updated_at)}</time>
          </div>
          <a
            className={`lk-button ${available ? '' : 'secondary'}`}
            href={`${base}/applications/${item.id}`}
          >
            {available ? 'Посмотреть' : 'Открыть'}
            <Icon name="arrow" />
          </a>
        </article>
      ))}
    </div>
  )
}

export function VolunteerWorkList({ available = false, query = '' }) {
  const [status, setStatus] = useState('')
  const [topic, setTopic] = useState('')
  const [sort, setSort] = useState('newest')
  const [q, setQ] = useState(query)
  const [search, setSearch] = useState(query)
  const [page, setPage] = useState(0)
  const [data, setData] = useState(null)
  const [stats, setStats] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    let alive = true
    const controller = new AbortController()
    const params = new URLSearchParams({
      scope: available ? 'available' : 'mine',
      q: search,
      sort,
      limit: 10,
      offset: page * 10,
    })
    if (status) params.set('status', status)
    if (topic) params.set('topic', topic)
    async function load() {
      try {
        const [result, summary] = await Promise.all([
          api(`/volunteer/applications?${params}`, {
            signal: controller.signal,
          }),
          api('/volunteer/applications/stats', { signal: controller.signal }),
        ])
        if (alive) {
          setData(result)
          setStats(summary)
          setError('')
        }
      } catch (e) {
        if (alive && !controller.signal.aborted) setError(e.message)
      }
    }
    load()
    const timer = setInterval(() => {
      if (!document.hidden) load()
    }, 30000)
    return () => {
      alive = false
      controller.abort()
      clearInterval(timer)
    }
  }, [available, status, topic, sort, search, page])
  function filter(set, value) {
    set(value)
    setPage(0)
  }
  return (
    <section>
      <div className="work-page-heading">
        <div>
          <h1>{available ? 'Доступные обращения' : 'Мои обращения'}</h1>
          <p className="lk-lead">
            {available
              ? 'Ознакомьтесь с вопросом и возьмите обращение, с которым готовы помочь.'
              : 'Ваши консультации, переписка с заявителями и готовые ответы.'}
          </p>
        </div>
        <a
          className="lk-button"
          href={`${base}/${available ? 'applications' : 'available'}`}
        >
          {available ? 'Мои обращения' : 'Взять новое обращение'}
          <Icon name="arrow" />
        </a>
      </div>
      {!available && (
        <div className="work-tabs" aria-label="Фильтр по статусу">
          {[
            ['', 'Все', stats?.total],
            ...Object.entries(workStatuses)
              .filter(([key]) => key !== 'accepted')
              .map(([key, [label]]) => [key, label, stats?.[key]]),
          ].map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              aria-pressed={status === key}
              className={status === key ? 'active' : ''}
              onClick={() => filter(setStatus, key)}
            >
              {label}
              <b>{count ?? '—'}</b>
            </button>
          ))}
        </div>
      )}
      <form
        className="work-filters"
        onSubmit={(event) => {
          event.preventDefault()
          filter(setSearch, q)
        }}
      >
        <label>
          Категория
          <select
            value={topic}
            onChange={(e) => filter(setTopic, e.target.value)}
          >
            <option value="">Все категории</option>
            {Object.entries(workTopics).map(([key, title]) => (
              <option key={key} value={key}>
                {title}
              </option>
            ))}
          </select>
        </label>
        <label>
          Сортировка
          <select
            value={sort}
            onChange={(e) => filter(setSort, e.target.value)}
          >
            <option value="newest">Сначала новые</option>
            <option value="oldest">Сначала старые</option>
          </select>
        </label>
        <label className="work-search-field">
          Поиск по обращениям
          <div>
            <input
              aria-label="Поиск по теме или номеру"
              value={q}
              maxLength={100}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Тема или номер обращения"
            />
            <button aria-label="Искать" type="submit">
              <Icon name="search" />
            </button>
          </div>
        </label>
      </form>
      <Failure error={error} />
      {data ? (
        <>
          <div className="lk-card work-list-card">
            <WorkRows items={data.items} available={available} />
            <EmptyWork count={data.items.length} available={available} />
            {!data.items.length && (status || topic || search) && (
              <p className="work-muted-note">
                По выбранным фильтрам ничего не найдено. Попробуйте изменить
                условия поиска.
              </p>
            )}
          </div>
          {data.total > 10 && (
            <div className="work-pagination">
              <button
                className="lk-button secondary"
                disabled={!page}
                onClick={() => setPage(page - 1)}
              >
                Назад
              </button>
              <span>
                {page + 1} / {Math.ceil(data.total / 10)}
              </span>
              <button
                className="lk-button secondary"
                disabled={(page + 1) * 10 >= data.total}
                onClick={() => setPage(page + 1)}
              >
                Далее
              </button>
            </div>
          )}
        </>
      ) : (
        !error && <p className="lk-muted">Загружаем обращения…</p>
      )}
    </section>
  )
}

export function WorkApplicationDetail({ id, user }) {
  const [item, setItem] = useState(null)
  const [history, setHistory] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [checks, setChecks] = useState([false, false, false])
  const [clarification, setClarification] = useState(false)
  const [draft, setDraft] = useState(null)
  const [text, setText] = useState('')
  const [files, setFiles] = useState([])
  const [notice, setNotice] = useState('')
  const editor = useRef(null)
  const volunteer = user.role === 'volunteer'
  const load = useCallback(async () => {
    try {
      const [detail, events] = await Promise.all([
        api(`/applications/${id}`),
        api(`/applications/${id}/history`),
      ])
      setItem((current) =>
        JSON.stringify(current) === JSON.stringify(detail) ? current : detail,
      )
      setHistory((current) =>
        JSON.stringify(current) === JSON.stringify(events) ? current : events,
      )
    } catch (e) {
      setError(e.message)
    }
  }, [id])
  useEffect(() => {
    // Fetch the application and its history when the route changes.
    // oxlint-disable-next-line react/set-state-in-effect
    load()
    const timer = setInterval(() => {
      if (!document.hidden) load()
    }, 10000)
    return () => clearInterval(timer)
  }, [load])
  useEffect(() => {
    if (!volunteer || !item?.assigned_at) return
    let alive = true
    api(`/volunteer/applications/${id}/draft`)
      .then((result) => {
        if (alive) {
          setDraft(result)
          setText(result.text)
        }
      })
      .catch((e) => {
        if (alive) setError(e.message)
      })
    return () => {
      alive = false
    }
  }, [id, volunteer, item?.assigned_at])
  useEffect(() => {
    const warn = (event) => {
      if ((draft && text !== draft.text) || files.length) {
        event.preventDefault()
        event.returnValue = ''
      }
    }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [draft, text, files.length])
  async function action(task) {
    if (busy) return
    setBusy(true)
    setError('')
    setNotice('')
    try {
      await task()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  async function save() {
    const result = await api(`/volunteer/applications/${id}/draft`, {
      method: 'PATCH',
      body: { text, version: draft.version },
    })
    setDraft(result)
    setNotice('Черновик сохранён')
    return result
  }
  function openChat(clarify = false) {
    setClarification(clarify)
    document
      .getElementById('application-chat')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
    if (!clarify)
      document
        .querySelector('#application-chat textarea')
        ?.focus({ preventScroll: true })
  }
  if (!item)
    return (
      <section>
        <Failure error={error} />
        {!error && <p>Загружаем обращение…</p>}
      </section>
    )
  const unclaimed = volunteer && !item.assigned_at
  const ready = item.status === 'answer_ready'
  const resolved = item.status === 'resolved'
  return (
    <section className="work-detail">
      <a
        className="lk-back"
        href={`${base}/${unclaimed ? 'available' : 'applications'}`}
      >
        <Icon name="back" />
        {unclaimed ? 'Доступные обращения' : 'Мои обращения'}
      </a>
      <div className="work-page-heading">
        <div>
          <p className="lk-muted">
            Обращение № {item.number} · {workDate(item.submitted_at)}
          </p>
          <h1>{unclaimed ? 'Взять обращение в работу' : item.title}</h1>
        </div>
        <WorkStatus value={item.status} />
      </div>
      <Failure error={error} />
      <div className="work-detail-grid">
        <div className="work-detail-main">
          <article className="lk-card work-info-card">
            <div className="work-card-title">
              <span className="lk-box-icon">
                <Icon name="file" />
              </span>
              <div>
                <h2>{volunteer ? item.title : 'Ваше обращение'}</h2>
                <p>{workTopics[item.topic]}</p>
              </div>
            </div>
            <h3>Описание ситуации</h3>
            <p className="work-prose">{item.description}</p>
            {item.actions_taken && (
              <>
                <h3>Что уже предпринималось</h3>
                <p className="work-prose">{item.actions_taken}</p>
              </>
            )}
            <h3>
              Материалы заявителя <span>({item.attachments.length})</span>
            </h3>
            {item.attachments.length ? (
              <ApplicationFiles id={id} attachments={item.attachments} />
            ) : (
              <p className="lk-muted">Файлы не прикреплены</p>
            )}
            {!unclaimed && (
              <div className="work-detail-actions">
                <button
                  className="lk-button secondary"
                  onClick={() => openChat()}
                  disabled={!item.assigned_at}
                >
                  <Icon name="chat" />
                  {volunteer ? 'Написать заявителю' : 'Написать волонтёру'}
                </button>
                {volunteer && !resolved && (
                  <button
                    className="lk-button secondary"
                    onClick={() => openChat(true)}
                  >
                    <Icon name="info" />
                    Запросить уточнение
                  </button>
                )}
              </div>
            )}
          </article>
          {unclaimed && (
            <div className="lk-card work-claim-card">
              <h2>Готовы помочь с этим вопросом?</h2>
              <p>
                После подтверждения обращение закрепится за вами, и откроется
                чат с заявителем.
              </p>
              {[
                'Я ознакомился(лась) с содержанием обращения',
                'У меня есть знания в этой области права',
                'У меня есть время подготовить ответ заявителю',
              ].map((label, index) => (
                <label key={label}>
                  <input
                    type="checkbox"
                    checked={checks[index]}
                    onChange={(e) =>
                      setChecks(
                        checks.map((value, i) =>
                          i === index ? e.target.checked : value,
                        ),
                      )
                    }
                  />
                  {label}
                </label>
              ))}
              <button
                className="lk-button"
                disabled={busy || !checks.every(Boolean)}
                onClick={() =>
                  action(async () => {
                    const result = await api(
                      `/volunteer/applications/${id}/claim`,
                      { method: 'POST' },
                    )
                    setItem(result)
                    await load()
                  })
                }
              >
                Взять обращение в работу
                <Icon name="arrow" />
              </button>
            </div>
          )}
          {volunteer && !unclaimed && !resolved && (
            <section className="lk-card work-editor" ref={editor}>
              <div className="work-section-heading">
                <h2>{ready ? 'Готовый ответ заявителю' : 'Черновик ответа'}</h2>
                <WorkStatus value={item.status} />
              </div>
              <p className="work-muted-note">
                Черновик виден только вам. Заявитель получит ответ после нажатия
                «Отправить ответ заявителю».
              </p>
              {draft ? (
                <>
                  {ready ? (
                    <p className="work-prose work-answer-preview">
                      {draft.text}
                    </p>
                  ) : (
                    <label className="lk-field">
                      <span>Текст ответа</span>
                      <textarea
                        name="answer"
                        rows={14}
                        maxLength={20000}
                        value={text}
                        onChange={(e) => setText(e.target.value)}
                        placeholder="Разберите ситуацию и изложите рекомендации заявителю…"
                        disabled={busy}
                      />
                    </label>
                  )}
                  {notice && (
                    <p className="lk-saved" role="status">
                      {notice}
                    </p>
                  )}
                  {ready ? (
                    <>
                      <WorkFileInput
                        files={files}
                        setFiles={setFiles}
                        disabled={busy}
                      />
                      <div className="work-detail-actions">
                        <button
                          className="lk-button"
                          disabled={busy}
                          onClick={() =>
                            action(async () => {
                              const body = new FormData()
                              body.append('version', draft.version)
                              files.forEach((file) =>
                                body.append('files', file),
                              )
                              const result = await api(
                                `/volunteer/applications/${id}/send`,
                                { method: 'POST', body },
                              )
                              setItem(result)
                              setFiles([])
                              await load()
                            })
                          }
                        >
                          {busy ? 'Отправляем…' : 'Отправить ответ заявителю'}
                          <Icon name="arrow" />
                        </button>
                        <button
                          className="lk-button secondary"
                          disabled={busy}
                          onClick={() =>
                            action(async () => {
                              await save()
                              await load()
                            })
                          }
                        >
                          <Icon name="edit" />
                          Редактировать ответ
                        </button>
                      </div>
                    </>
                  ) : (
                    <div className="work-detail-actions">
                      <button
                        className="lk-button secondary"
                        disabled={busy}
                        onClick={() => action(save)}
                      >
                        Сохранить черновик
                      </button>
                      <button
                        className="lk-button"
                        disabled={busy || !text.trim()}
                        onClick={() =>
                          action(async () => {
                            const saved = await save()
                            setItem(
                              await api(
                                `/volunteer/applications/${id}/prepare`,
                                {
                                  method: 'POST',
                                  body: { version: saved.version },
                                },
                              ),
                            )
                            await load()
                          })
                        }
                      >
                        Подготовить ответ
                        <Icon name="arrow" />
                      </button>
                    </div>
                  )}
                </>
              ) : (
                <p className="lk-muted">Загружаем черновик…</p>
              )}
            </section>
          )}
          {item.answer_text && (
            <section className="lk-card work-final-answer">
              <div className="work-card-title">
                <span className="lk-box-icon resolved">
                  <Icon name="check" />
                </span>
                <div>
                  <h2>
                    {volunteer
                      ? 'Ответ отправлен заявителю'
                      : 'Ответ специалиста'}
                  </h2>
                  <p>
                    {workDate(item.answered_at)} · {item.volunteer_name}
                  </p>
                </div>
              </div>
              <p className="work-prose">{item.answer_text}</p>
              <p className="work-muted-note">
                Документы к ответу находятся в переписке ниже. Вы можете
                продолжить обсуждение в чате.
              </p>
            </section>
          )}
          {!unclaimed && (
            <ApplicationConversation
              key={id}
              item={item}
              user={user}
              onActivity={load}
              clarification={clarification}
              setClarification={setClarification}
            />
          )}
        </div>
        <aside className="work-detail-aside">
          <section className="lk-card work-contact-card">
            <h2>{volunteer ? 'Заявитель' : 'Ваш волонтёр'}</h2>
            <span className="lk-box-icon">
              <Icon name="user" />
            </span>
            <h3>
              {volunteer
                ? item.contact_name
                : item.volunteer_name || 'Пока не назначен'}
            </h3>
            {volunteer ? (
              <p>
                {item.contact_email}
                <br />
                {item.contact_phone}
              </p>
            ) : (
              <p>
                {item.volunteer_name
                  ? 'Общайтесь со специалистом в чате по этому обращению.'
                  : 'Обращение доступно одобренным волонтёрам. После приёма здесь появится имя специалиста.'}
              </p>
            )}
          </section>
          <section className="lk-card work-history">
            <h2>История обращения</h2>
            <ol>
              {history.map((entry) => (
                <li key={entry.id}>
                  <span />
                  <div>
                    <strong>{entry.text}</strong>
                    <time dateTime={entry.created_at}>
                      {workDate(entry.created_at)}
                    </time>
                  </div>
                </li>
              ))}
            </ol>
          </section>
        </aside>
      </div>
    </section>
  )
}
