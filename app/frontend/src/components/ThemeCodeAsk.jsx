import React from 'react'
import { useI18n } from '../i18n/index.jsx'
import { useTheme } from '../lib/theme.jsx'
import AskCard from './AskCard.jsx'

// Asks before an installed theme's code is run, or says why it did not.
const SAYS = { new: ['run', 'what', 'trust'], stalled: ['stalled', 'stalledSay'], failed: ['failed', 'failedSay'], ingress: ['ingress', 'ingressSay'] }
const YES = { new: 'yes', stalled: 'again' }

function useQuestion() {
  const { codeAsk, answerCodeAsk } = useTheme()
  const { t } = useI18n()
  if (!codeAsk) return null
  const [title, ...lines] = SAYS[codeAsk.why].map((key) => t(`themeCode.${key}`, { name: codeAsk.pkg.name }))
  const yes = YES[codeAsk.why]
  return { title, lines, detail: codeAsk.detail || '', yes: yes ? t(`themeCode.${yes}`) : '', no: t(yes ? 'themeCode.no' : 'common.ok'), answer: answerCodeAsk }
}

// For a theme that says it asks in its own way (`ownQuestions`), which draws
// this somewhere inside itself: CR300, whose wheel has to reach the answers.
// `Ask` is its own question.
export function CodeQuestion({ Ask }) {
  const q = useQuestion()
  if (!q) return null
  return (
    <Ask title={q.title} action={q.yes || q.no} cancelLabel={q.no} cancelable={Boolean(q.yes)}
         onConfirm={() => q.answer(Boolean(q.yes))} onClose={() => q.answer(false)}>
      {[...q.lines, q.detail].filter(Boolean).map((line) => <p key={line}>{line}</p>)}
    </Ask>
  )
}

export default function ThemeCodeAsk() {
  const { theme } = useTheme()
  const q = useQuestion()
  if (!q || theme.ownQuestions) return null
  return (
    <AskCard title={q.title} lines={q.lines} detail={q.detail} choices={[
      ...(q.yes ? [{ label: q.yes, onChoose: () => q.answer(true) }] : []),
      { label: q.no, onChoose: () => q.answer(false) },
    ]} />
  )
}
