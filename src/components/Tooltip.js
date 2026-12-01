import React, { useState, useEffect, useRef } from 'react'
import classNames from 'classnames'
import { Manager, Reference, Popper } from 'react-popper'
import Count from './Count'
import SectionTallyCount from './SectionTallyCount'
import styles from '../styles/Tooltip.css'
import { allowRedirection, redirectionHandler } from '../util/badgeRedirection'
import { logoUrl } from '../util/assets'

const SectionTally = ({ className, tally }) => (
  <div className={classNames(styles.tally, className)}>
    <div className={styles.tallyCounts}>
      <SectionTallyCount type='introduction' count={(tally && tally.introduction && tally.introduction.toLocaleString()) || 0} showLabels />
      <SectionTallyCount type='methods' count={(tally && tally.methods && tally.methods.toLocaleString()) || 0} showLabels />
      <SectionTallyCount type='results' count={(tally && tally.results && tally.results.toLocaleString()) || 0} showLabels />
      <SectionTallyCount type='discussion' count={(tally && tally.discussion && tally.discussion.toLocaleString()) || 0} showLabels />
      <SectionTallyCount type='other' count={(tally && tally.other && tally.other.toLocaleString()) || 0} showLabels />
    </div>
  </div>
)

const NoticeCounts = ({ notices }) => {
  if (!notices || notices.length === 0 || !Array.isArray(notices)) {
    return null
  }

  const counts = notices.reduce((acc, nextStatus) => {
    if (!acc[nextStatus]) {
      acc[nextStatus] = 0
    }

    acc[nextStatus] += 1

    return acc
  }, {})

  return (
    <div className={styles.notices}>
      {notices.map((status, i) => (
        <div key={`${i}-${status}`} className={styles.notice}>
          <div className={styles.tallyCounts}>
            {(status === 'Retracted' || status === 'Withdrawn')
              ? (
                <Count type='retractions' />
                )
              : (
                <Count type='notices' />
                )}
          </div>
          <div className={styles.noticeLabel}>
            {(status === 'Retracted' || status === 'Withdrawn')
              ? (
                <span className={classNames(styles.retractionsCopy, styles[status])}>
                  This paper has been {status.toLowerCase()} {counts[status]} {counts[status] === 1 ? 'time' : 'times'}
                </span>
                )
              : (
                <span className={classNames(styles.noticeCopy, styles[status])}>
                  This paper {status.toLowerCase().replace('has ', `has ${counts[status]} `)}
                </span>
                )}
          </div>
        </div>
      ))}
    </div>
  )
}

const Tally = ({ className, tally, notices, showTotal }) => (
  <div className={classNames(styles.tally, className)}>
    <NoticeCounts notices={notices} />
    <div className={styles.tallyCounts}>
      {showTotal && <Count type='publications' count={tally && tally.citingPublications ? tally.citingPublications.toLocaleString() : 0} className={styles.tallyCount} />}
      <Count type='supporting' count={tally && tally.supporting ? tally.supporting.toLocaleString() : 0} className={styles.tallyCount} />
      <Count type='mentioning' count={tally && tally.mentioning ? tally.mentioning.toLocaleString() : 0} className={styles.tallyCount} />
      <Count type='contrasting' count={tally && tally.contradicting ? tally.contradicting.toLocaleString() : 0} className={styles.tallyCount} />
    </div>
    <div className={styles.labels}>
      {showTotal && <span className={styles.label}>Citing Publications</span>}
      <span className={styles.label}>Supporting</span>
      <span className={styles.label}>Mentioning</span>
      <span className={styles.label}>Contrasting</span>
    </div>
  </div>
)

const Link = ({ className, href, children }) => (
  <a className={classNames(styles.link, className)} href={href} target='_blank' rel='noopener noreferrer'>
    {children}
  </a>
)

const Message = ({ className, allowRedirect }) => (
  <div className={className}>
    {allowRedirect && (
      <p>
        See how this article has been cited at <Link href='https://scite.ai'>scite.ai</Link>
      </p>
    )}
    <p className={styles.message}>
      Scite shows how a scientific paper has been cited by providing the context of the citation, a classification describing whether it supports, mentions, or contrasts the cited claim, and a label indicating in which section the citation was made.
    </p>
  </div>
)

const TooltipContent = ({ tally, notices, showTotal, sciteBaseUrl, allowRedirect }) => (
  <div className={styles.tooltipContent}>
    <img className={styles.logo} src={logoUrl()} alt='Scite logo on extension' />
    <span className={styles.slogan}>Smart Citations</span>

    <Tally tally={tally} notices={notices} showTotal={showTotal} />
    {tally && allowRedirect && <a className={styles.button} href={`${sciteBaseUrl}/reports/${tally.doi}`} target='_blank' rel='noopener noreferrer'>View Citations</a>}
    <Message allowRedirect={allowRedirect} />
  </div>
)

const SectionTallyTooltipContent = ({ tally, sciteBaseUrl, allowRedirect }) => (
  <div>
    <img className={styles.logo} src={logoUrl()} alt='Scite logo on extension' />
    <span className={styles.slogan}>Cited in Sections</span>
    <SectionTally tally={tally} />
    {tally && allowRedirect && <a className={styles.button} href={`${sciteBaseUrl}/reports/${tally.doi}`} target='_blank' rel='noopener noreferrer'>View Citations</a>}
    <Message allowRedirect={allowRedirect} />
  </div>
)

const TooltipPopper = ({
  show,
  doi,
  tally,
  notices,
  placement,
  flip,
  slide,
  handleMouseEnter,
  handleMouseLeave,
  tallyType,
  showTotal,
  sciteBaseUrl,
  id,
  popperElRef,
  handleKeyDown,
  handleBlur
}) => {
  let updatePosition
  // XXX: Hack to fix positioning on first load, sorry
  useEffect(() => {
    if (updatePosition) {
      setTimeout(updatePosition)
    }
  }, [tally])

  const [allowRedirect] = useState(() => allowRedirection())

  const handleClickTooltip = (event) => {
    const url = `${sciteBaseUrl}/reports/${doi}`
    redirectionHandler(url, event)
  }

  return (
    <Popper
      placement={placement}
      strategy='fixed'
      modifiers={[
        {
          name: 'preventOverflow',
          options: {
            mainAxis: false
          }
        },
        {
          name: 'offset',
          options: {
            offset: [slide || 0, 12]
          }
        },
        {
          name: 'flip',
          options: flip
            ? {}
            : {
                fallbackPlacements: []
              }
        }
      ]}
    >
      {({ ref, style, placement, arrowProps, update }) => {
        updatePosition = update

        return (
          <div
            ref={(el) => { ref(el); popperElRef.current = el }}
            id={id}
            className={
              classNames(styles.tooltip, {
                [styles.tooltipShow]: show
              })
            }
            style={style}
            data-placement={placement}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            onClick={handleClickTooltip}
            // Keep focus where it is on mousedown: Safari and Firefox on Mac don't focus a clicked
            // link, so the badge's blur (relatedTarget null) would close the tooltip before the click
            onMouseDown={(e) => e.preventDefault()}
            onKeyDown={handleKeyDown}
            onBlur={handleBlur}
          >
            {tallyType === 'smart_citations' && (<TooltipContent tally={tally} notices={notices} showTotal={showTotal} sciteBaseUrl={sciteBaseUrl} allowRedirect={allowRedirect} />)}
            {tallyType === 'sections' && (<SectionTallyTooltipContent tally={tally} sciteBaseUrl={sciteBaseUrl} allowRedirect={allowRedirect} />)}
          </div>
        )
      }}
    </Popper>
  )
}

export const Tooltip = ({
  doi,
  tally,
  notices,
  showZero,
  placement = 'top',
  flip,
  slide = 0,
  children,
  tallyType = 'smart_citations',
  showTotal = true,
  useTestEnv = false,
  forceShow = false
}) => {
  const [showTooltip, setShowTooltip] = useState(false)
  // Random, not a counter: two badge bundles on one page would both start at 1
  const [id] = useState(() => `scite-badge-tooltip-${Math.random().toString(36).slice(2, 10)}`)
  const referenceElRef = useRef(null)
  const popperElRef = useRef(null)
  // Refs so pending hover timers survive re-renders and keyboard dismissal can cancel them
  const showTimerRef = useRef(null)
  const hideTimerRef = useRef(null)

  const setOpen = (open) => {
    clearTimeout(showTimerRef.current)
    clearTimeout(hideTimerRef.current)
    setShowTooltip(open)
  }

  const sciteBaseUrl = useTestEnv ? 'https://staging.scite.ai' : 'https://scite.ai'

  const handleMouseEnter = () => {
    if (placement === 'none') {
      return
    }

    clearTimeout(hideTimerRef.current)
    showTimerRef.current = setTimeout(() => {
      setShowTooltip(true)
    }, 500)
  }

  const handleMouseLeave = () => {
    if (placement === 'none') {
      return
    }

    clearTimeout(showTimerRef.current)
    hideTimerRef.current = setTimeout(() => {
      // Keep it open if a keyboard user has focus inside the tooltip
      const popper = popperElRef.current
      if (popper && popper.contains(document.activeElement)) {
        return
      }
      setShowTooltip(false)
    }, 300)
  }

  if (placement === 'none') {
    return children
  }

  // This is a hack because section tallies don't return citingPublications
  const hasZeroCites = tallyType === 'smart_citations' ? (tally && tally.total === 0 && tally.citingPublications === 0) : tally && tally.total === 0
  const canShow = !(hasZeroCites && !showZero) || forceShow
  const show = (showTooltip && canShow) || forceShow

  // Keyboard: Enter/Space on the badge toggles the tooltip, Escape closes it
  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      if (showTooltip) {
        // The badge sits on publisher pages: don't let this Escape also close their modal
        e.stopPropagation()
        setOpen(false)
        referenceElRef.current && referenceElRef.current.focus()
      }
    } else if ((e.key === 'Enter' || e.key === ' ') && e.target === referenceElRef.current) {
      // e.target, not currentTarget: links nested in the badge keep their own Enter
      e.preventDefault()
      setOpen(!showTooltip)
    }
  }

  // Screen readers activate a role=button with a click (detail 0); a real mouse click keeps
  // its existing behavior (the badge links to the report)
  const handleClick = (e) => {
    if (e.detail === 0 && e.target === referenceElRef.current) {
      setOpen(!showTooltip)
    }
  }

  // Close once focus leaves both the badge and the tooltip
  const handleBlur = (e) => {
    const next = e.relatedTarget
    const inside = (el) => el && next && el.contains(next)
    if (!inside(referenceElRef.current) && !inside(popperElRef.current)) {
      setShowTooltip(false)
    }
  }
  return (
    <Manager>
      <Reference>
        {({ ref }) => (
          <div
            className={styles.reference}
            ref={(el) => { ref(el); referenceElRef.current = el }}
            onMouseEnter={handleMouseEnter}
            onMouseLeave={handleMouseLeave}
            // A badge whose tooltip can never show isn't a control
            {...(canShow && {
              tabIndex: 0,
              role: 'button',
              'aria-expanded': show,
              'aria-controls': id,
              onKeyDown: handleKeyDown,
              onBlur: handleBlur,
              onClick: handleClick
            })}
          >
            {children}
          </div>
        )}
      </Reference>
      <TooltipPopper
        show={show}
        doi={doi}
        tally={tally}
        notices={notices}
        placement={placement}
        flip={flip}
        slide={slide}
        handleMouseEnter={handleMouseEnter}
        handleMouseLeave={handleMouseLeave}
        tallyType={tallyType}
        showTotal={showTotal}
        sciteBaseUrl={sciteBaseUrl}
        id={id}
        popperElRef={popperElRef}
        handleKeyDown={handleKeyDown}
        handleBlur={handleBlur}
      />
    </Manager>
  )
}
export default Tooltip
