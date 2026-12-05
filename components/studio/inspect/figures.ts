import { askRecord } from '@/lib/assistant/ask-record'
import { inspectRecord } from './verified-record'

function date(iso: string, year = true) {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric', month: 'short', ...(year && { year: 'numeric' as const }), timeZone: 'UTC',
  }).format(new Date(iso + 'T00:00:00Z')).toUpperCase()
}

const checked = inspectRecord.revision.slice(0, 7) + ' · ' + date(inspectRecord.date)
const revision = process.env.STUDIO_BUILD_REVISION

export const buildRows = [
  { label: 'BUILD', value: revision && revision !== 'LOCAL BUILD' ? revision.slice(0, 7) : 'LOCAL BUILD',
    source: process.env.STUDIO_BUILD_DATE ? date(process.env.STUDIO_BUILD_DATE) : undefined },
  { label: 'SCRIPT', value: Math.round(inspectRecord.brotliBytes / 1000) + ' KB BROTLI', scope: ', ALL ROUTES', source: checked },
  { label: 'PASSING', value: `${inspectRecord.scene} SCENE, ${inspectRecord.assistant} ASSISTANT, ${inspectRecord.retrieval} RETRIEVAL`, source: checked },
]

export const askData = `LAST TEST, ${date(askRecord.date, false)}: ${askRecord.questions} QUESTIONS, ${askRecord.answered} ANSWERED, ${askRecord.declinedBeforeModel} DECLINED, ${askRecord.failedChecks === 0 ? 'NONE' : askRecord.failedChecks} FAILED THE CHECKS`
