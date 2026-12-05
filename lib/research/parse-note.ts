export type NoteBlock =
  | { kind: 'paragraph' | 'heading'; text: string }
  | { kind: 'ul' | 'ol'; items: string[] }

export function parseNote(markdown: string) {
  const lines = markdown.replace(/^---\r?\n[^\n]*\n---(?:\r?\n|$)/, '').split(/\r?\n/)
  const blocks: NoteBlock[] = []
  let question: string | undefined
  let current: NoteBlock | undefined

  for (const raw of lines) {
    const line = raw.trim()
    if (!line || /^#\s/.test(line)) {
      current = undefined
      continue
    }
    const heading = /^#{2,}\s+(.*)$/.exec(line)
    if (heading) {
      current = undefined
      if (question === undefined) question = heading[1].replace(/:$/, '')
      else blocks.push({ kind: 'heading', text: heading[1] })
      continue
    }
    const item = /^([-*]|\d+\.)\s+(.*)$/.exec(line)
    if (item) {
      const kind = item[1].endsWith('.') ? 'ol' : 'ul'
      if (current?.kind !== kind) {
        current = { kind, items: [] }
        blocks.push(current)
      }
      current.items.push(item[2])
    } else if (current?.kind === 'paragraph') {
      current.text += ' ' + line
    } else {
      current = { kind: 'paragraph', text: line }
      blocks.push(current)
    }
  }
  return { question, blocks }
}
