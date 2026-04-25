import { forwardRef } from 'react'

const PhoneFrame = forwardRef(function PhoneFrame({ focusedScreen }, screenAreaRef) {
  return (
    <div className="phone-frame-wrap">
      <div className="phone-frame" aria-label="iPhone 17 frame">
        <div className="phone-side phone-side-power" aria-hidden="true" />
        <div className="phone-side phone-side-volume-up" aria-hidden="true" />
        <div className="phone-side phone-side-volume-down" aria-hidden="true" />

        <div className="phone-bezel">
          <div className="phone-screen-area" ref={screenAreaRef}>
            {!focusedScreen && (
              <div className="phone-screen-empty">
                <div className="phone-screen-empty-icon">&#128241;</div>
                <div className="phone-screen-empty-title">No agent picked</div>
                <div className="phone-screen-empty-hint">
                  Tap an avatar in the room to peek at what they&rsquo;re watching.
                </div>
              </div>
            )}
            {focusedScreen?.isPaused ? <div className="phone-screen-paused">Paused</div> : null}
          </div>

          <div className="phone-home-indicator" aria-hidden="true" />
        </div>
      </div>
    </div>
  )
})

export default PhoneFrame
