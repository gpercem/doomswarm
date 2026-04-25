import { useEffect } from 'react'

export default function Library() {
  useEffect(() => {
    if (window.electronAPI) {
      window.electronAPI.setFocusedScreen({ screenId: null })
    }
  }, [])

  return (
    <section className="library">
      <div className="library-empty">
        <div className="library-empty-icon">&#128218;</div>
        <h1>Library</h1>
        <p>Nothing here yet.</p>
      </div>
    </section>
  )
}
