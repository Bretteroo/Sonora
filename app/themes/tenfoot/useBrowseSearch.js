import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { api } from '../../frontend/src/lib/api.js'
import { artUrl, cachedArt } from '../../frontend/src/components/Art.jsx'
import { libraryRootRows } from '../../frontend/src/lib/libraryPrefs.js'
import { sameSearch, localCategories, localAnswer, serviceAnswer } from '../../frontend/src/lib/searchChips.js'
import { householdOf, readStored, searchScopesForRoom, writeStored } from './data.js'

const SEARCH_SOURCE_KEY = 'sonora.tenfoot.searchSource'
const LIBRARY_CATEGORIES_KEY = 'sonora.tenfoot.librarySearchCategories'
const EMPTY_SEARCH = { term: '', available: [], category: '', categories: [], loading: false, error: '' }

function readLibraryCategories() {
  try {
    const ids = JSON.parse(readStored(LIBRARY_CATEGORIES_KEY))
    return Array.isArray(ids) ? ids.filter((id) => typeof id === 'string') : null
  } catch {
    return null
  }
}

function interleaveCategories(categories) {
  const lists = categories.map((c) => (c.items || []).map((item) => ({ ...item, searchCategory: { id: c.id, title: c.title } })))
  const out = []
  for (let i = 0; lists.some((l) => i < l.length); i += 1) for (const l of lists) if (i < l.length) out.push(l[i])
  return out
}

export function useBrowseSearch({
  node, atLibrary, households, systemFilter, zones, activeZone, servicesByHh, libraryByHh,
  sections, recentZone, libraryPrefs, t,
}) {
  const { scopes, allLabel, activeHousehold } = useMemo(
    () => searchScopesForRoom({ households, systemFilter, zones, activeZone, servicesByHh, libraryByHh, t }),
    [households, systemFilter, zones, activeZone, servicesByHh, libraryByHh, t])

  const recentSearchZone = recentZone ?? activeZone?.uuid
  const searchScopes = useMemo(() => [
    ...scopes,
    ...sections.filter(({ household, hzone }) => hzone && (!activeHousehold || household.id === activeHousehold))
      .flatMap(({ household, hzone }) => [
        { key: `${household.id}:playlists`, local: 'playlists', name: t('desk.browse.playlists') },
        { key: `${household.id}:favorites`, local: 'favorites', name: t('desk.browse.favorites') },
      ].map((source) => ({ ...source, hh: household.id, hzone, gen: household.generation }))),
    ...(recentSearchZone && recentSearchZone !== 'SONORA_BROWSER' ? [{
      key: 'recent', local: 'recent', name: t('tf.recent'), hzone: recentSearchZone,
      hh: householdOf(households, recentSearchZone)?.id,
    }] : []),
  ], [scopes, sections, activeHousehold, households, recentSearchZone, t])

  const [term, setTerm] = useState('')
  const submittedTerm = term.trim()
  const [rememberedScope, setRememberedScope] = useState(() => readStored(SEARCH_SOURCE_KEY))
  const [scope, setScope] = useState(null)
  const [pickedCategory, setPickedCategory] = useState('')
  const [pickedLibraryCategories, setPickedLibraryCategories] = useState(readLibraryCategories)
  const libraryQuery = useRef(null)
  const restoring = useRef(false)
  const [search, setSearch] = useState(EMPTY_SEARCH)
  const playingSid = activeZone?.transport?.service_id ?? null
  useEffect(() => {
    if (!node.root || restoring.current) return
    const remembered = searchScopes.find((source) => source.key === rememberedScope)
    const playing = playingSid
      ? scopes.find((source) => source.id === playingSid && source.hh === activeHousehold) ||
        scopes.find((source) => source.id === playingSid)
      : null
    const preferred = remembered || playing || searchScopes[0] || null
    setScope((current) => current?.key === preferred?.key && current?.hzone === preferred?.hzone ? current : preferred)
  }, [node.root, searchScopes, rememberedScope, playingSid, scopes, activeHousehold])

  useEffect(() => {
    if (node.root || restoring.current) return
    const contextual = atLibrary ? scopes.find((source) => source.library && source.hh === node.hh)
      : node.service && (scopes.find((source) => source.id === node.service &&
        String(source.account) === String(node.account ?? '') && source.hh === node.hh) ||
        scopes.find((source) => source.id === node.service))
    setScope((current) => contextual || searchScopes.find((source) => source.key === current?.key) || searchScopes[0] || null)
  }, [node.root, atLibrary, node.service, node.account, node.hh, scopes, searchScopes])
  const librarySearchZone = scope?.library ? scope.hzone : null
  const [librarySearchRoots, setLibrarySearchRoots] = useState(null)
  useEffect(() => {
    if (!librarySearchZone) return undefined
    let canceled = false
    api.browse('A:', { zone: librarySearchZone, count: 20 })
      .then(({ items }) => { if (!canceled) setLibrarySearchRoots({ zone: librarySearchZone, items: items || [] }) })
      .catch((error) => { if (!canceled) setLibrarySearchRoots({ zone: librarySearchZone, error: error.message }) })
    return () => { canceled = true }
  }, [librarySearchZone])
  const rootsReady = Boolean(librarySearchZone && librarySearchRoots?.zone === librarySearchZone)
  const libraryCategories = useMemo(() => rootsReady && librarySearchRoots.items
    ? libraryRootRows(librarySearchRoots.items, libraryPrefs, t).filter((row) => row.id.startsWith('A:'))
      .map(({ id, title }) => ({ id, title }))
    : null, [rootsReady, librarySearchRoots, libraryPrefs, t])
  const selectedLibraryCategories = useMemo(() => {
    if (!libraryCategories?.length) return []
    const selected = pickedLibraryCategories
      ? libraryCategories.filter(({ id }) => pickedLibraryCategories.includes(id)) : []
    return selected.length ? selected : libraryCategories
  }, [libraryCategories, pickedLibraryCategories])
  const toggleLibraryCategory = (id) => {
    const ids = selectedLibraryCategories.map((category) => category.id)
    if (ids.length === 1 && ids[0] === id) return
    const next = ids.includes(id) ? ids.filter((key) => key !== id) : [...ids, id]
    setPickedLibraryCategories(next)
    writeStored(LIBRARY_CATEGORIES_KEY, JSON.stringify(next))
  }
  useLayoutEffect(() => {
    const q = submittedTerm
    if (restoring.current && !search.loading) return undefined
    if (!librarySearchZone || !q) { libraryQuery.current = null; return undefined }

    if (libraryQuery.current?.q !== q || libraryQuery.current?.zone !== librarySearchZone) {
      libraryQuery.current = { q, zone: librarySearchZone, matches: new Map() }
    }
    const { matches } = libraryQuery.current
    const base = { ...EMPTY_SEARCH, term: q, scopeKey: scope.key }
    const results = () => selectedLibraryCategories.flatMap((category) => {
      const items = matches.get(category.id)?.items
      return items?.length ? [{ ...category, items }] : []
    })
    const pending = selectedLibraryCategories.filter(({ id }) => !matches.get(id)?.items)
    setSearch({ ...base, categories: results(), loading: !rootsReady || pending.length > 0,
      error: rootsReady ? librarySearchRoots.error || '' : '' })
    if (!pending.length) return undefined

    let canceled = false
    const timer = setTimeout(() => {
      const requests = pending.map(({ id }) => {
        const previous = matches.get(id)
        if (previous) return previous.request
        const entry = {}
        entry.request = api.browse(`${id}:${q}`, { zone: librarySearchZone, count: 30 })
          .then(({ items = [] }) => { entry.items = items })
          .catch((error) => { matches.delete(id); throw error })
        matches.set(id, entry)
        return entry.request
      })
      Promise.allSettled(requests).then((answers) => {
        if (canceled) return
        const failure = answers.find((answer) => answer.status === 'rejected')
        setSearch({ ...base, categories: results(), error: failure?.reason?.message || '' })
      })
    }, 450)
    return () => { canceled = true; clearTimeout(timer) }
  }, [librarySearchZone, submittedTerm, scope?.key, selectedLibraryCategories, rootsReady, librarySearchRoots])

  useEffect(() => {
    if (!restoring.current) setPickedCategory('')
  }, [scope?.key])
  useEffect(() => { restoring.current = false })
  useLayoutEffect(() => {
    const q = submittedTerm
    if (restoring.current && !search.loading) return undefined
    if (!scope || !q) { setSearch(EMPTY_SEARCH); return undefined }
    if (librarySearchZone) return undefined
    let canceled = false
    // A chip filters what the search already found (lib/searchChips.js).
    const local = sameSearch(search, q, scope) && localCategories(search, scope, pickedCategory)
    if (local) { setSearch((prev) => localAnswer(prev, pickedCategory, local)); return undefined }
    setSearch((prev) => ({
      ...(sameSearch(prev, q, scope) ? prev : { ...EMPTY_SEARCH, term: q, scopeKey: scope.key }),
      loading: true, error: '', ...(prev.picked === pickedCategory ? {} : { categories: [] }),
    }))
    const timer = setTimeout(() => {
      if (scope.all) {
        const targets = scopes.filter((s) => !s.all && !s.library)
        setSearch({ ...EMPTY_SEARCH, term: q, scopeKey: scope.key, sections: [], order: targets.map((x) => x.key), loading: true, error: '' })
        let waiting = targets.length
        for (const target of targets) {
          api.searchService(target.id, { zone: target.hzone, term: q, account: target.account, count: 6 })
            .then((result) => {
              if (canceled) return
              const items = interleaveCategories(result.categories || [])
              setSearch((prev) => !sameSearch(prev, q, scope) ? prev : ({ ...prev, sections: [...(prev.sections || []), {
                scope: target, items, displayTypes: result.display_types || {}, error: result.error ? result.error.message : '' }] }))
            })
            .catch((exc) => {
              if (!canceled) setSearch((prev) => !sameSearch(prev, q, scope) ? prev : ({ ...prev, sections: [...(prev.sections || []), { scope: target, items: [], error: exc?.message || '' }] }))
            })
            .finally(() => { waiting -= 1; if (!canceled && waiting <= 0) setSearch((prev) => sameSearch(prev, q, scope) ? { ...prev, loading: false } : prev) })
        }
        if (!targets.length) setSearch((prev) => ({ ...prev, loading: false }))
        return
      }
      if (scope.local) {
        api[scope.local](scope.hzone).then(({ items = [] }) => {
          if (canceled) return
          const query = q.toLocaleLowerCase()
          const matches = items.filter((item) => {
            const fields = scope.local === 'playlists' ? [item.title] : [item.title, item.artist, item.album, item.description]
            return fields.some((field) => field?.toLocaleLowerCase().includes(query))
          }).map((item) => {
            if (scope.local === 'playlists') return { ...item, is_container: true, item_type: 'playlist' }
            if (scope.local === 'favorites') return { ...item, kind: 'favorite' }
            return { ...item, id: item.uri || item.id, is_container: false,
              art: item.art ? cachedArt(artUrl(item.host, item.art)) : '' }
          })
          setSearch({ ...EMPTY_SEARCH, term: q, scopeKey: scope.key,
            categories: matches.length ? [{ id: scope.local, items: matches }] : [] })
        }).catch((error) => {
          if (!canceled) setSearch({ ...EMPTY_SEARCH, term: q, error: error.message })
        })
        return
      }
      api.searchService(scope.id, { zone: scope.hzone, term: q, account: scope.account, category: pickedCategory, count: 30 })
        .then((result) => {
          if (canceled) return
          setSearch((prev) => serviceAnswer(prev, { q, scope, picked: pickedCategory, result }))
        })
        .catch((exc) => { if (!canceled) setSearch({ term: q, available: [], category: '', categories: [], loading: false, error: exc?.message || '' }) })
    }, 450)
    return () => { canceled = true; clearTimeout(timer) }
  }, [submittedTerm, scope, pickedCategory, librarySearchZone]) // eslint-disable-line react-hooks/exhaustive-deps
  const searching = Boolean(scope && submittedTerm)
  const serviceSearchCategories = searching && !scope.library && !scope.all && !scope.local &&
    search.scopeKey === scope.key ? search.available : []

  const selectScope = (source) => {
    setScope(source)
    setRememberedScope(source.key)
    writeStored(SEARCH_SOURCE_KEY, source.key)
  }
  const toggleServiceCategory = (id) => setPickedCategory((current) => current === id ? '' : id)
  const captureSearch = () => ({ scope, term, results: search, category: pickedCategory, libraryCategories: pickedLibraryCategories })
  const restoreSearch = ({ scope, term, results, category, libraryCategories }) => {
    restoring.current = true
    setScope(scope)
    setTerm(term)
    setSearch(results)
    setPickedCategory(category)
    setPickedLibraryCategories(libraryCategories)
  }

  return {
    activeHousehold, allLabel, scopes, searchScopes, scope, selectScope, term, setTerm, search, searching,
    libraryCategories, selectedLibraryCategories, toggleLibraryCategory,
    pickedCategory, serviceSearchCategories, toggleServiceCategory, captureSearch, restoreSearch,
  }
}
