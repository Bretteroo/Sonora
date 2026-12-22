import React from 'react'
import { useI18n } from '../../frontend/src/i18n/index.jsx'
import { SearchBar, Skeleton } from './m3.jsx'
import { KIND_SHAPES } from './shapes.js'

export function ServiceFilter({ value, onChange, ref, initialFocus }) {
  const { t } = useI18n()
  const label = t('tf.filterServices')
  return (
    <div className="tf-service-filter" data-service-filter>
      <SearchBar ref={ref} value={value} onChange={onChange} label={label} placeholder={label} initialFocus={initialFocus} />
    </div>
  )
}

export function ServiceCatalog({ services, filter, onPick, children }) {
  const { t } = useI18n()
  const query = filter.toLowerCase()
  const shown = services?.filter((service) => service.name.toLowerCase().includes(query))
  return (
    <div className="tf-stack tf-service-catalog">
      {children}
      {shown ? <ServiceRows services={shown} t={t} onPick={onPick} />
        : <Skeleton label={t('desk.browse.loading')} kind="list" rows={6} />}
    </div>
  )
}

// The catalog of services as cards: a logo, the name, and how it signs in.
function ServiceRows({ services, onPick, t }) {
  return (
    <div className="tf-sourcecards-grid tf-add-service-list">
      {services.map((svc) => {
        const unpairable = svc.pairable === false
        return (
          <button key={svc.id} type="button" className="tf-sourcecard" data-browse-key={`service:${svc.id}`} disabled={unpairable} title={unpairable ? t('desk.add.unpairable', { service: svc.name }) : ''}
                  onClick={() => !unpairable && onPick(svc)}>
            <span className="tf-state" aria-hidden="true" />
            <span className="tf-sourcecard-icon" style={{ clipPath: KIND_SHAPES.service }}>{svc.icon ? <img src={svc.icon} alt="" /> : <span className="tf-initials">{svc.initials}</span>}</span>
            <span className="tf-sourcecard-title">{svc.name}</span>
            <span className="tf-sourcecard-sub">{unpairable ? t('desk.add.appOnly') : svc.in_use ? t('desk.add.another') : t(`desk.add.auth.${svc.auth}`)}</span>
          </button>
        )
      })}
    </div>
  )
}
