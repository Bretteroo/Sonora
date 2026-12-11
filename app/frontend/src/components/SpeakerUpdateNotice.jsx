import React from 'react'
import { useI18n } from '../i18n/index.jsx'
import { updateNotice } from '../lib/version.js'

// The question before a speaker update, as paragraphs: the lead, a block per
// system with each build on a line, the warning, and the link to Sonos' notes
// on what the update brings (S2 only; `notes` false leaves it out). `one`
// words it for a single speaker (lib/version.js, updateNotice). `pending`
// is a list of { household, update }. The space between the paragraphs is its
// own, so the notice reads the same in every theme's dialog; a theme can add
// to it through `className`.
const STACK = { display: 'grid', gap: '0.9em' }
const PARA = { margin: 0 }
export default function SpeakerUpdateNotice({ households, pending, one = false, notes = true, className = '' }) {
  const { t } = useI18n()
  const notice = updateNotice(t, households, pending, { one })
  return (
    <div className={`update-notice ${className}`.trim()} style={STACK}>
      <p style={PARA}>{notice.lead}</p>
      {notice.sections.map((section, i) => (
        <p key={i} className="update-notice-builds" style={PARA}>
          {section.heading && <>{section.heading}<br /></>}
          {section.lines.map((line, j) => <React.Fragment key={j}>{j > 0 && <br />}{line}</React.Fragment>)}
        </p>
      ))}
      <p style={PARA}>{notice.warning}</p>
      {notes && notice.notes && (
        <p className="update-notes" style={PARA}><a href={notice.notes} target="_blank" rel="noopener noreferrer">{t('desk.update.notes')}</a></p>
      )}
    </div>
  )
}
