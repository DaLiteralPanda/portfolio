import { useState } from 'react'
import Hero from './hero/Hero'
import Dive from './dive/Dive'
import { hasWebGL, useReducedMotion } from './lib/hooks'
import { Footer, Projects, Skills } from './sections/Sections'

export default function App() {
  const still = useReducedMotion()
  const [gl] = useState(hasWebGL)
  // Reduced motion or no WebGL: the plain, static page.
  if (still || !gl) {
    return (
      <>
        <Hero />
        <main>
          <Projects />
          <Skills />
        </main>
        <Footer />
      </>
    )
  }
  return (
    <>
      <Hero />
      <main className="main--dive">
        <Dive>
          <Projects dive />
          <div className="dive__floor">
            <Skills dive />
            <Footer dive />
          </div>
        </Dive>
      </main>
    </>
  )
}
