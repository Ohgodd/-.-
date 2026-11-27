import { useState } from 'react'
import {
  contactTarget,
  demoContactVerified,
  DEMO_CODE,
} from './demo-verification'
import './demo-verification.css'

export default function DemoVerification({ form, setForm }) {
  const [error, setError] = useState('')

  function requestCode(channel) {
    const target = contactTarget(form, channel)
    if (
      channel === 'email'
        ? !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(target)
        : target.length < 10
    ) {
      setError(
        channel === 'email'
          ? 'Сначала укажите корректную почту.'
          : 'Сначала укажите корректный телефон.',
      )
      return
    }
    setError('')
    setForm((current) => ({
      ...current,
      [`${channel}Code`]: '',
      demoVerification: { ...current.demoVerification, [channel]: target },
    }))
  }

  return (
    <section className="demo-verification" aria-label="Подтверждение контактов">
      <h3 className="field-section-title">Подтверждение контактов</h3>
      <p className="demo-verification-note">
        Демо-режим: письма и SMS не отправляются. Код для обоих контактов —{' '}
        {DEMO_CODE}.
      </p>
      <div className="reg-fields">
        {['email', 'phone'].map((channel) => {
          const requested = Boolean(
            form.demoVerification?.[channel] &&
            form.demoVerification[channel] === contactTarget(form, channel),
          )
          const verified = demoContactVerified(form, channel)
          return (
            <div className="demo-verification-contact" key={channel}>
              <label className="reg-field">
                <span>
                  {channel === 'email' ? 'Код для почты' : 'Код для телефона'}{' '}
                  <em>*</em>
                </span>
                <input
                  name={`${channel}Code`}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  placeholder="6 цифр"
                  disabled={!requested}
                  required={requested}
                  value={requested ? form[`${channel}Code`] || '' : ''}
                  onChange={(event) =>
                    setForm((current) => ({
                      ...current,
                      [`${channel}Code`]: event.target.value.replace(/\D/g, ''),
                    }))
                  }
                />
              </label>
              <button
                type="button"
                className="button button-outline"
                onClick={() => requestCode(channel)}
              >
                {requested ? 'Получить код повторно' : 'Получить код'}{' '}
                {channel === 'email' ? 'для почты' : 'для телефона'}
              </button>
              <small role="status">
                {verified
                  ? 'Подтверждено в демо-режиме'
                  : requested
                    ? `Демо-код: ${DEMO_CODE}`
                    : 'Запросите код, затем введите его выше.'}
              </small>
            </div>
          )
        })}
      </div>
      {error && (
        <p className="reg-error" role="alert">
          {error}
        </p>
      )}
    </section>
  )
}
