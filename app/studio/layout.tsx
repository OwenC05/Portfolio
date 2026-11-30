import { Besley, Hanken_Grotesk, National_Park } from 'next/font/google'
import type { ReactNode } from 'react'

const besley = Besley({
  subsets: ['latin'],
  weight: ['400', '500'],
  display: 'block',
  adjustFontFallback: false,
  variable: '--font-besley',
})

const hanken = Hanken_Grotesk({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'block',
  adjustFontFallback: false,
  variable: '--font-hanken',
})

const park = National_Park({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'block',
  adjustFontFallback: false,
  preload: false,
  variable: '--font-park',
})

export default function StudioLayout({ children }: { children: ReactNode }) {
  return (
    <div className={`${besley.variable} ${hanken.variable} ${park.variable}`}>
      {children}
    </div>
  )
}
