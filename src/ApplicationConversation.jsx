import { useCallback, useEffect, useRef, useState } from 'react'
import { api, downloadFile } from './api'
import Icon from './CabinetIcon'
import PhotoGallery, { SelectedAttachments } from './PhotoAttachments'
import { isPhoto, MAX_ATTACHMENT_BYTES } from './attachments'
import { workDate } from './work-options'
import './volunteer-work.css'

export function ApplicationFiles({ id, attachments }) {
  const [error, setError] = useState('')
  return (
    <>
      <div className="lk-downloads">
        {attachments
          .filter((file) => !isPhoto(file))
          .map((file) => (
            <button
              key={file.id}
              onClick={async () => {
                try {
                  setError('')
                  await downloadFile(id, file)
                } catch (e) {
                  setError(e.message)
                }
              }}
            >
              <Icon name="clip" />
              <span>
                {file.filename}
                <small>{(file.size / 1024).toFixed(1)} КБ</small>
              </span>
              <Icon name="download" />
            </button>
          ))}
      </div>
      {attachments.some(isPhoto) && (
        <PhotoGallery application={{ id, attachments }} />
      )}
      {error && (
        <p className="lk-error" role="alert">
          {error}
        </p>
      )}
    </>
  )
}

export function WorkFileInput({ files, setFiles, disabled = false }) {
  const [error, setError] = useState('')
  function choose(event) {
    const added = Array.from(event.target.files || [])
    event.target.value = ''
    if (
      files.length + added.length > 10 ||
      added.some(
        (file) =>
          file.size > MAX_ATTACHMENT_BYTES ||
          !/\.(pdf|docx?|jpe?g|png)$/i.test(file.name),
      )
    ) {
      setError('До 10 файлов: PDF, DOC, DOCX, JPG, PNG, каждый до 5 МБ.')
      return
    }
    setError('')
    setFiles([...files, ...added])
  }
  return (
    <div className="work-upload">
      <label className="work-file-button">
        <Icon name="clip" />
        <span>Прикрепить файлы</span>
        <input
          type="file"
          multiple
          accept=".pdf,.doc,.docx,.jpg,.jpeg,.png"
          disabled={disabled}
          onChange={choose}
        />
      </label>
      <small>До 10 файлов, каждый до 5 МБ</small>
      <SelectedAttachments
        files={files}
        onRemove={
          disabled
            ? undefined
            : (index) => setFiles(files.filter((_, i) => i !== index))
        }
      />
      {error && (
        <p className="lk-error" role="alert">
          {error}
        </p>
      )}
    </div>
  )
}

export default function ApplicationConversation({
  item,
  user,
  onActivity,
  clarification,
  setClarification,
}) {
  const [data, setData] = useState({ items: [], has_more: false })
  const [text, setText] = useState('')
  const [files, setFiles] = useState([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [loaded, setLoaded] = useState(false)
  const [older, setOlder] = useState([])
  const [hasOlder, setHasOlder] = useState(null)
  const textRef = useRef(null)
  const activeRequest = useRef(false)
  const messagesRef = useRef(null)
  const followLatest = useRef(true)
  const load = useCallback(async () => {
    if (activeRequest.current) return
    activeRequest.current = true
    try {
      const result = await api(`/applications/${item.id}/messages`)
      setData((current) => ({
        has_more: current.items.length ? current.has_more : result.has_more,
        items: [
          ...new Map(
            [...result.items, ...current.items].map((entry) => [
              entry.id,
              entry,
            ]),
          ).values(),
        ].sort(
          (a, b) =>
            a.created_at.localeCompare(b.created_at) ||
            a.id.localeCompare(b.id),
        ),
      }))
      setLoaded(true)
    } catch (e) {
      setError(e.message)
    } finally {
      activeRequest.current = false
    }
  }, [item.id])
  useEffect(() => {
    if (!item.assigned_at) return
    // Load the server conversation when this application becomes assigned.
    // oxlint-disable-next-line react/set-state-in-effect
    load()
    const timer = setInterval(() => {
      if (!document.hidden) load()
    }, 10000)
    window.addEventListener('focus', load)
    return () => {
      clearInterval(timer)
      window.removeEventListener('focus', load)
    }
  }, [load, item.assigned_at])
  useEffect(() => {
    if (clarification) textRef.current?.focus()
  }, [clarification])
  useEffect(() => {
    if (followLatest.current && messagesRef.current) {
      messagesRef.current.scrollTop = messagesRef.current.scrollHeight
    }
  }, [data.items.length])
  async function more() {
    try {
      const first = older[0] || data.items[0]
      const result = await api(
        `/applications/${item.id}/messages?before=${first.id}`,
      )
      followLatest.current = false
      setOlder((current) => [...result.items, ...current])
      setHasOlder(result.has_more)
    } catch (e) {
      setError(e.message)
    }
  }
  async function send(event) {
    event.preventDefault()
    if (busy || (!text.trim() && !files.length)) return
    setBusy(true)
    setError('')
    try {
      const body = new FormData()
      body.append('text', text)
      body.append('kind', clarification ? 'clarification' : 'message')
      files.forEach((file) => body.append('files', file))
      const sent = await api(`/applications/${item.id}/messages`, {
        method: 'POST',
        body,
      })
      followLatest.current = true
      setData((current) => ({ ...current, items: [...current.items, sent] }))
      setText('')
      setFiles([])
      setClarification?.(false)
      await load()
      onActivity?.()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }
  const combined = [
    ...new Map(
      [...older, ...data.items].map((entry) => [entry.id, entry]),
    ).values(),
  ]
  return (
    <section
      className="lk-card work-chat"
      id="application-chat"
      aria-label="Переписка по обращению"
    >
      <header>
        <Icon name="chat" />
        <h2>
          {user.role === 'volunteer' ? 'Чат с заявителем' : 'Чат с волонтёром'}
        </h2>
        <span>По этому обращению</span>
      </header>
      {!item.assigned_at ? (
        <p className="work-chat-empty">
          Чат откроется, когда волонтёр возьмёт обращение в работу.
        </p>
      ) : (
        <>
          <div
            className="work-chat-messages"
            ref={messagesRef}
            onScroll={(event) => {
              const element = event.currentTarget
              followLatest.current =
                element.scrollHeight -
                  element.scrollTop -
                  element.clientHeight <
                100
            }}
            aria-live="polite"
            aria-relevant="additions"
          >
            {(hasOlder ?? data.has_more) && (
              <button
                type="button"
                className="lk-button secondary"
                onClick={more}
              >
                Ранние сообщения
              </button>
            )}
            {!combined.length && (
              <p className="work-chat-empty">
                {loaded
                  ? 'Сообщений пока нет. Здесь можно уточнить детали и обменяться документами.'
                  : 'Загружаем переписку…'}
              </p>
            )}
            {combined.map((entry) => (
              <article
                key={entry.id}
                className={`work-message ${entry.sender_id === user.id ? 'own' : ''} ${entry.kind}`}
              >
                <div className="work-message-heading">
                  <strong>
                    {entry.sender_id === user.id ? 'Вы' : entry.sender_name}
                  </strong>
                  <time dateTime={entry.created_at}>
                    {workDate(entry.created_at)}
                  </time>
                </div>
                {entry.kind !== 'message' && (
                  <b className="work-message-kind">
                    {entry.kind === 'answer'
                      ? 'Готовый ответ по обращению'
                      : 'Запрос уточнения'}
                  </b>
                )}
                {entry.text && <p>{entry.text}</p>}
                {entry.attachments.length > 0 && (
                  <ApplicationFiles
                    id={item.id}
                    attachments={entry.attachments}
                  />
                )}
              </article>
            ))}
          </div>
          <form className="work-chat-compose" onSubmit={send}>
            {clarification && (
              <div className="work-clarification">
                Запрос уточнения: обращение будет ожидать ответа заявителя.
                <button
                  type="button"
                  onClick={() => setClarification(false)}
                  aria-label="Отменить запрос уточнения"
                >
                  <Icon name="close" />
                </button>
              </div>
            )}
            <label className="lk-field">
              <span>
                {clarification ? 'Что нужно уточнить?' : 'Ваше сообщение'}
              </span>
              <textarea
                ref={textRef}
                name="message"
                value={text}
                onChange={(e) => setText(e.target.value)}
                maxLength={5000}
                required={clarification}
                rows={3}
                placeholder="Напишите сообщение…"
                disabled={busy}
              />
            </label>
            <WorkFileInput files={files} setFiles={setFiles} disabled={busy} />
            <div className="work-compose-footer">
              <small>{text.length}/5000</small>
              <button
                className="lk-button"
                disabled={busy || (!text.trim() && !files.length)}
              >
                {busy
                  ? 'Отправляем…'
                  : clarification
                    ? 'Отправить запрос'
                    : 'Отправить сообщение'}
                <Icon name="arrow" />
              </button>
            </div>
          </form>
        </>
      )}
      {error && (
        <p className="lk-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
