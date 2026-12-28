import React from 'react'
import * as Icon from './Icons.jsx'
import './caution.css'

// Every service listed is on the Sonos system. One whose login Sonora can't use
// is marked 'sonos', in yellow: it can be seen but not browsed until it is
// linked here.
//
// An account-less service on the system needs no Sonora link, so it gets none.
export function serviceCaution(service) {
  // One that has closed down has nothing left to link to.
  if (!service || service.ended) return null
  const browsable = service.sonora_token ?? service.sonora_linked
  // A service whose home needs no credentials is browsable whatever Sonora
  // holds for it: Sonos Radio answers its browse endpoint anonymously, and
  // marking it cautioned put a warning on a service that opens perfectly
  // well and offers nothing to fix.
  if (!browsable && service.auth !== 'Anonymous' && !service.public_browse) return 'sonos'
  return null
}

// The mark itself. Small, a colored disc with a caution triangle overlaying
// the bottom-right corner of an icon (the parent must be positioned). Large, a
// colored oval beside the text that explains the state: the service's own
// logo sits in its left half and the triangle in its right, so the mark names
// the service it is about. `logo` is { icon, initials } for that.
export function CautionBadge({ kind, size = 'small', title, logo }) {
  if (!kind) return null
  return (
    <span className="svc-caution" data-kind={kind} data-size={size}
          role="img" aria-label={title} title={title}>
      {size === 'large' && (
        <span className="svc-caution-logo">
          {logo?.icon ? <img src={logo.icon} alt="" /> : <span>{logo?.initials ?? ''}</span>}
        </span>
      )}
      <Icon.Caution />
    </span>
  )
}
