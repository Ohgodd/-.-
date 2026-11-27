import { useEffect, useMemo, useRef, useState } from 'react'
import { api, downloadFile } from './api'
import Icon from './CabinetIcon'
import { isPhoto } from './attachments'
import './photo-attachments.css'

function LocalPhoto({ file, onRemove }) {
  const image = useRef(null)
  const [broken, setBroken] = useState(false)
  useEffect(() => {
    const url = URL.createObjectURL(file)
    image.current.src = url
    return () => URL.revokeObjectURL(url)
  }, [file])
  return (
    <figure className="lk-photo-tile">
      <div className="lk-photo-tile-image">
        <img
          ref={image}
          alt={file.name}
          onError={() => setBroken(true)}
          hidden={broken}
        />
        {broken && (
          <span className="lk-photo-unavailable">
            Не удалось показать превью
          </span>
        )}
        {onRemove && (
          <button
            type="button"
            className="lk-photo-remove"
            aria-label={`Удалить ${file.name}`}
            onClick={onRemove}
          >
            <Icon name="close" />
          </button>
        )}
      </div>
      <figcaption>
        <strong title={file.name}>{file.name}</strong>
        <small>{(file.size / 1024 / 1024).toFixed(2)} МБ</small>
      </figcaption>
    </figure>
  )
}

export function SelectedAttachments({ files, onRemove }) {
  const photos = files
    .map((file, index) => ({ file, index }))
    .filter(({ file }) => isPhoto(file))
  const documents = files
    .map((file, index) => ({ file, index }))
    .filter(({ file }) => !isPhoto(file))
  return (
    <div className="lk-attachment-selection">
      {photos.length > 0 && (
        <section aria-label="Выбранные фотографии">
          <div className="lk-photo-label">
            <Icon name="image" />
            <span>
              Фотографии <b>{photos.length}</b>
            </span>
          </div>
          <div className="lk-photo-grid">
            {photos.map(({ file, index }) => (
              <LocalPhoto
                key={`${file.name}-${file.size}-${file.lastModified}-${index}`}
                file={file}
                onRemove={onRemove ? () => onRemove(index) : undefined}
              />
            ))}
          </div>
        </section>
      )}
      {documents.length > 0 && (
        <ul className="lk-selected-files">
          {documents.map(({ file, index }) => (
            <li key={`${file.name}-${index}`}>
              <Icon name="clip" />
              <span>
                {file.name}{' '}
                <small>{(file.size / 1024 / 1024).toFixed(2)} МБ</small>
              </span>
              {onRemove && (
                <button
                  type="button"
                  aria-label={`Удалить ${file.name}`}
                  onClick={() => onRemove(index)}
                >
                  <Icon name="close" />
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

export default function PhotoGallery({ application }) {
  const photos = useMemo(
    () => application.attachments.filter(isPhoto),
    [application.attachments],
  )
  const [entries, setEntries] = useState([])
  const [active, setActive] = useState(0)
  const [attempt, setAttempt] = useState(0)
  const [downloadError, setDownloadError] = useState('')
  const [downloading, setDownloading] = useState(false)
  const thumbnails = useRef(null)
  useEffect(() => {
    const controller = new AbortController()
    const urls = []
    Promise.all(
      photos.map(async (file) => {
        try {
          const blob = await api(
            `/applications/${application.id}/files/${file.id}`,
            { download: true, signal: controller.signal },
          )
          if (controller.signal.aborted) return { file }
          const url = URL.createObjectURL(
            new Blob([blob], { type: file.content_type }),
          )
          urls.push(url)
          return { file, url }
        } catch (error) {
          return { file, error: error.message }
        }
      }),
    ).then((results) => {
      if (!controller.signal.aborted) setEntries(results)
    })
    return () => {
      controller.abort()
      urls.forEach((url) => URL.revokeObjectURL(url))
    }
  }, [application.id, photos, attempt])
  useEffect(() => {
    const strip = thumbnails.current
    const button = strip?.querySelector(`[data-index="${active}"]`)
    if (button)
      strip.scrollTo({
        left:
          strip.scrollLeft +
          button.getBoundingClientRect().left -
          strip.getBoundingClientRect().left -
          (strip.clientWidth - button.clientWidth) / 2,
      })
  }, [active])
  const entry = entries[active]
  const selected = photos[active]
  const select = (index) => setActive((index + photos.length) % photos.length)
  async function download() {
    setDownloadError('')
    setDownloading(true)
    try {
      await downloadFile(application.id, selected)
    } catch (error) {
      setDownloadError(error.message)
    } finally {
      setDownloading(false)
    }
  }
  return (
    <section
      className="lk-photo-gallery"
      aria-label="Прикреплённые фотографии"
      aria-roledescription="карусель"
    >
      <div className="lk-photo-gallery-heading">
        <span>
          <Icon name="image" />
          Фото {active + 1} из {photos.length}
        </span>
        <button type="button" onClick={download} disabled={downloading}>
          <Icon name="download" />
          {downloading ? 'Скачиваем…' : 'Скачать фото'}
        </button>
      </div>
      <div
        className="lk-photo-stage"
        tabIndex={0}
        aria-label="Просмотр фотографий. Переключайте стрелками влево и вправо."
        onKeyDown={(event) => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault()
            select(active + (event.key === 'ArrowLeft' ? -1 : 1))
          }
        }}
      >
        {entry?.url ? (
          <img
            src={entry.url}
            alt={selected.filename}
            onError={() =>
              setEntries((current) =>
                current.map((item, index) =>
                  index === active
                    ? {
                        ...item,
                        url: undefined,
                        error:
                          'Не удалось показать изображение. Файл можно скачать.',
                      }
                    : item,
                ),
              )
            }
          />
        ) : (
          <div className="lk-photo-placeholder">
            {entry?.error ? (
              <>
                <Icon name="image" />
                <p>{entry.error}</p>
                <button
                  type="button"
                  onClick={() => {
                    setEntries([])
                    setAttempt((value) => value + 1)
                  }}
                >
                  Повторить загрузку
                </button>
              </>
            ) : (
              <>
                <span className="lk-loader" />
                <p>Загружаем фотографию…</p>
              </>
            )}
          </div>
        )}
        {photos.length > 1 && (
          <>
            <button
              type="button"
              className="lk-photo-arrow previous"
              aria-label="Предыдущая фотография"
              onClick={() => select(active - 1)}
            >
              <Icon name="back" />
            </button>
            <button
              type="button"
              className="lk-photo-arrow next"
              aria-label="Следующая фотография"
              onClick={() => select(active + 1)}
            >
              <Icon name="arrow" />
            </button>
          </>
        )}
      </div>
      <div className="lk-photo-caption" aria-live="polite">
        <strong>{selected.filename}</strong>
        <span>{(selected.size / 1024 / 1024).toFixed(2)} МБ</span>
      </div>
      {photos.length > 1 && (
        <>
          <div
            className="lk-photo-thumbnails"
            ref={thumbnails}
            aria-label="Выбор фотографии"
          >
            {photos.map((file, index) => (
              <button
                key={file.id}
                type="button"
                data-index={index}
                className={index === active ? 'active' : ''}
                aria-label={`Показать фото ${index + 1}: ${file.filename}`}
                aria-pressed={index === active}
                onClick={() => select(index)}
              >
                {entries[index]?.url ? (
                  <img src={entries[index].url} alt="" />
                ) : (
                  <Icon name="image" />
                )}
                <span>{index + 1}</span>
              </button>
            ))}
          </div>
        </>
      )}
      {downloadError && (
        <p className="lk-error" role="alert">
          {downloadError}
        </p>
      )}
    </section>
  )
}
