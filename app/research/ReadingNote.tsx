import { parseNote } from '@/lib/research/parse-note'
import styles from './research.module.css'

function inline(text: string) {
  return text.split(/(\*\*[^*]+\*\*|\*[^*]+\*)/g).map((part, index) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4)
      return <strong key={index}>{part.slice(2, -2)}</strong>
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2)
      return <em key={index}>{part.slice(1, -1)}</em>
    return part
  })
}

export default function ReadingNote({ note }: { note: string }) {
  const { question, blocks } = parseNote(note)
  return (
    <details className={styles.note}>
      <summary>
        <span className={styles.tag}>My notes</span>
        <span className={styles.q}>{question}</span>
      </summary>
      <div className={styles.noteBody}>
        {blocks.map((block, index) => {
          if ('items' in block) {
            const List = block.kind
            return (
              <List key={index}>
                {block.items.map((item, i) => <li key={i}>{inline(item)}</li>)}
              </List>
            )
          }
          const Tag = block.kind === 'heading' ? 'h4' : 'p'
          return <Tag key={index}>{inline(block.text)}</Tag>
        })}
      </div>
    </details>
  )
}
