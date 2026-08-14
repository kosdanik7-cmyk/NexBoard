import * as React from "react"

const MOBILE_BREAKPOINT = 768
const MOBILE_LANDSCAPE_WIDTH = 960
const MOBILE_LANDSCAPE_HEIGHT = 500

function matchesMobileLayout() {
  return window.innerWidth < MOBILE_BREAKPOINT
    || (window.innerWidth <= MOBILE_LANDSCAPE_WIDTH && window.innerHeight <= MOBILE_LANDSCAPE_HEIGHT)
}

export function useIsMobile() {
  const [isMobile, setIsMobile] = React.useState(undefined)

  React.useEffect(() => {
    const mql = window.matchMedia(`(max-width: ${MOBILE_BREAKPOINT - 1}px), (max-width: ${MOBILE_LANDSCAPE_WIDTH}px) and (max-height: ${MOBILE_LANDSCAPE_HEIGHT}px) and (orientation: landscape)`)
    const onChange = () => {
      setIsMobile(matchesMobileLayout())
    }
    mql.addEventListener("change", onChange)
    setIsMobile(matchesMobileLayout())
    return () => mql.removeEventListener("change", onChange);
  }, [])

  return !!isMobile
}
